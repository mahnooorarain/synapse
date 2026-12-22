/**
 * Roles / users / activity / AI-streaming smoke test with in-memory fakes
 * and NO live database.
 * Run: npm run test:roles
 *
 * Covers: RolesGuard matrix (incl. fresh role from DB beating a stale JWT
 * claim), registration role resolution + first-user-admin bootstrap,
 * self-demote and last-admin protection, claim-admin only when no admin
 * exists, activity record() never throwing, and the SSE event sequence.
 */
import 'reflect-metadata';
import * as assert from 'assert';
import { EventEmitter } from 'events';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ActivityService } from '../src/activity/activity.service';
import { AuthService } from '../src/auth/auth.service';
import { OAuthService } from '../src/auth/oauth.service';
import { DatasetsService } from '../src/datasets/datasets.service';
import { RegisterDto } from '../src/auth/dto/register.dto';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { chunkAnswerWords, streamAskResponse } from '../src/insights/ask-stream';
import {
  canClaimAdmin,
  resolveRegistrationRole,
  roleAllowed,
  roleChangeError,
} from '../src/users/role-rules';
import { UserRole } from '../src/users/user.entity';
import { UsersService } from '../src/users/users.service';

const { ADMIN, ANALYST, VIEWER } = UserRole;

function fakeUsersRepository(seed: any[] = []) {
  const rows = [...seed];
  let counter = rows.length;
  const matches = (row: any, where: any = {}) =>
    Object.entries(where).every(([key, value]) => row[key] === value);
  return {
    rows,
    create: (value: any) => ({ ...value }),
    save: async (value: any) => {
      if (!value.id) value.id = `user-${++counter}`;
      value.createdAt = value.createdAt ?? new Date();
      const index = rows.findIndex((row) => row.id === value.id);
      if (index >= 0) rows[index] = value;
      else rows.push(value);
      return value;
    },
    findOne: async ({ where = {} }: any = {}) => rows.find((row) => matches(row, where)) ?? null,
    find: async ({ where = {} }: any = {}) => rows.filter((row) => matches(row, where)),
    count: async ({ where = {} }: any = {}) => rows.filter((row) => matches(row, where)).length,
  };
}

function guardContext(user: any) {
  const request: any = { user };
  return {
    request,
    context: {
      getHandler: () => () => undefined,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => request }),
    } as any,
  };
}

async function main() {
  // ---- Pure role rules ----
  assert.strictEqual(roleAllowed(ADMIN, [ADMIN, ANALYST]), true);
  assert.strictEqual(roleAllowed(ANALYST, [ADMIN, ANALYST]), true);
  assert.strictEqual(roleAllowed(VIEWER, [ADMIN, ANALYST]), false);
  assert.strictEqual(roleAllowed(VIEWER, []), true, 'no @Roles = any authenticated role');
  assert.strictEqual(roleAllowed(undefined, [ADMIN]), false);

  // First account ever is forced admin; later choices honoured; default analyst.
  assert.strictEqual(
    resolveRegistrationRole({ requestedRole: VIEWER, existingUserCount: 0 }),
    ADMIN,
  );
  assert.strictEqual(
    resolveRegistrationRole({ requestedRole: VIEWER, existingUserCount: 3 }),
    VIEWER,
  );
  assert.strictEqual(resolveRegistrationRole({ existingUserCount: 3 }), ANALYST);

  assert.ok(roleChangeError({ actorId: 'a', targetId: 'a', targetRole: ADMIN, newRole: VIEWER, adminCount: 2 })?.includes('own role'));
  assert.ok(roleChangeError({ actorId: 'a', targetId: 'b', targetRole: ADMIN, newRole: ANALYST, adminCount: 1 })?.includes('last admin'));
  assert.strictEqual(roleChangeError({ actorId: 'a', targetId: 'b', targetRole: ADMIN, newRole: ANALYST, adminCount: 2 }), null);
  assert.strictEqual(roleChangeError({ actorId: 'a', targetId: 'b', targetRole: VIEWER, newRole: ADMIN, adminCount: 1 }), null);
  assert.strictEqual(canClaimAdmin(false), true);
  assert.strictEqual(canClaimAdmin(true), false);
  console.log('role-rules: ok');

  // ---- RolesGuard matrix + fresh role from DB ----
  const dbUsers: Record<string, any> = {
    'admin-1': { id: 'admin-1', email: 'a@test.dev', role: ADMIN },
    'analyst-1': { id: 'analyst-1', email: 'n@test.dev', role: ANALYST },
    'viewer-1': { id: 'viewer-1', email: 'v@test.dev', role: VIEWER },
  };
  const guardUsers: any = { findById: async (id: string) => dbUsers[id] ?? null };

  async function runGuard(required: UserRole[] | undefined, tokenUser: any) {
    const guard = new RolesGuard(
      { getAllAndOverride: () => required } as any,
      guardUsers,
    );
    const { request, context } = guardContext(tokenUser);
    try {
      const allowed = await guard.canActivate(context);
      return { allowed, status: 200, request };
    } catch (error: any) {
      return { allowed: false, status: error.getStatus(), request };
    }
  }

  // Mutation endpoints: admin + analyst in, viewer 403.
  for (const [id, expected] of [['admin-1', 200], ['analyst-1', 200], ['viewer-1', 403]] as const) {
    const result = await runGuard([ADMIN, ANALYST], { id, email: 'x@test.dev', role: 'stale' });
    assert.strictEqual(result.status, expected, `${id} on mutation route`);
  }
  // Admin-only endpoints.
  for (const [id, expected] of [['admin-1', 200], ['analyst-1', 403], ['viewer-1', 403]] as const) {
    const result = await runGuard([ADMIN], { id, email: 'x@test.dev', role: 'stale' });
    assert.strictEqual(result.status, expected, `${id} on admin route`);
  }
  // Read-only GET (no @Roles): everyone authenticated passes.
  for (const id of ['admin-1', 'analyst-1', 'viewer-1']) {
    const result = await runGuard(undefined, { id, email: 'x@test.dev', role: 'stale' });
    assert.strictEqual(result.allowed, true, `${id} on read route`);
  }
  // Stale JWT claim must not win: token says admin, DB says viewer -> 403,
  // and request.user.role is refreshed to the DB value.
  const stale = await runGuard([ADMIN, ANALYST], { id: 'viewer-1', email: 'v@test.dev', role: ADMIN });
  assert.strictEqual(stale.status, 403, 'demoted user loses access immediately');
  assert.strictEqual(stale.request.user.role, VIEWER);
  // Deleted account -> 401.
  const gone = await runGuard([ADMIN], { id: 'missing', email: 'x@test.dev', role: ADMIN });
  assert.strictEqual(gone.status, 401);
  console.log('RolesGuard matrix: ok');

  // ---- UsersService: claim-admin, role change protections ----
  const repo = fakeUsersRepository([
    { id: 'owner', name: 'Owner', email: 'owner@test.dev', role: ANALYST, createdAt: new Date() },
    { id: 'second', name: 'Second', email: 'second@test.dev', role: VIEWER, createdAt: new Date() },
  ]);
  const users = new UsersService(repo as any);

  assert.deepStrictEqual(await users.adminStatus('owner'), { hasAdmin: false, myRole: ANALYST });
  const claimed = await users.claimAdmin('owner');
  assert.strictEqual(claimed.role, ADMIN, 'owner claims first admin');
  assert.deepStrictEqual(await users.adminStatus('second'), { hasAdmin: true, myRole: VIEWER });
  // Nobody else can claim once an admin exists.
  await assert.rejects(() => users.claimAdmin('second'), (e: any) => e.getStatus() === 403);
  await assert.rejects(() => users.claimAdmin('owner'), (e: any) => e.getStatus() === 403);

  // Self role change refused (403), even for the admin.
  await assert.rejects(
    () => users.changeRole('owner', 'owner', VIEWER),
    (e: any) => e.getStatus() === 403 && /own role/.test(e.message),
  );
  // Demoting the last admin refused (400) — exercised at service level;
  // in HTTP flow the actor is an admin, so this is defence in depth.
  await assert.rejects(
    () => users.changeRole('second', 'owner', ANALYST),
    (e: any) => e.getStatus() === 400 && /last admin/.test(e.message),
  );
  // Normal promotion works and reports the previous role.
  const promoted = await users.changeRole('owner', 'second', ANALYST);
  assert.strictEqual(promoted.user.role, ANALYST);
  assert.strictEqual(promoted.previousRole, VIEWER);
  // With two admins, demoting one is fine.
  await users.changeRole('owner', 'second', ADMIN);
  const demoted = await users.changeRole('owner', 'second', VIEWER);
  assert.strictEqual(demoted.user.role, VIEWER);
  await assert.rejects(
    () => users.changeRole('owner', 'missing', VIEWER),
    (e: any) => e.getStatus() === 404,
  );
  const listed = await users.listAll();
  assert.strictEqual(listed.length, 2);
  assert.deepStrictEqual(Object.keys(listed[0]).sort(), ['createdAt', 'email', 'id', 'name', 'role']);
  console.log('UsersService claim/role-change: ok');

  // ---- Registration: bootstrap + chosen role + activity ----
  const regRepo = fakeUsersRepository();
  const regUsers = new UsersService(regRepo as any);
  (regUsers as any).findByEmailWithPassword = async (email: string) =>
    regRepo.rows.find((row) => row.email === email) ?? null;
  const activityEntries: any[] = [];
  const fakeActivity: any = { record: async (entry: any) => activityEntries.push(entry) };
  const auth = new AuthService(
    regUsers,
    { signAsync: async (payload: any) => `token-for-${payload.sub}` } as any,
    fakeActivity,
  );

  const first = await auth.register({
    name: 'First', email: 'first@test.dev', password: 'password123', role: VIEWER,
  } as RegisterDto);
  assert.strictEqual(first.user.role, ADMIN, 'first user forced admin despite choosing viewer');
  const second = await auth.register({
    name: 'Second', email: 'second@test.dev', password: 'password123', role: VIEWER,
  } as RegisterDto);
  assert.strictEqual(second.user.role, VIEWER, 'chosen role honoured after bootstrap');
  const third = await auth.register({
    name: 'Third', email: 'third@test.dev', password: 'password123',
  } as RegisterDto);
  assert.strictEqual(third.user.role, ANALYST, 'default role is analyst');
  const loggedIn = await auth.login({ email: 'first@test.dev', password: 'password123' } as any);
  assert.strictEqual(loggedIn.user.role, ADMIN);
  assert.deepStrictEqual(
    activityEntries.map((entry) => entry.action),
    ['register', 'register', 'register', 'login'],
  );
  console.log('AuthService registration/login: ok');

  // ---- RegisterDto role validation ----
  const validDto = plainToInstance(RegisterDto, {
    name: 'Valid User', email: 'valid@test.dev', password: 'password123', role: 'viewer',
  });
  assert.strictEqual((await validate(validDto)).length, 0);
  const badDto = plainToInstance(RegisterDto, {
    name: 'Bad User', email: 'bad@test.dev', password: 'password123', role: 'superuser',
  });
  assert.ok((await validate(badDto)).length > 0, 'invalid role rejected');
  const noRoleDto = plainToInstance(RegisterDto, {
    name: 'No Role', email: 'norole@test.dev', password: 'password123',
  });
  assert.strictEqual((await validate(noRoleDto)).length, 0, 'role is optional');
  console.log('RegisterDto validation: ok');

  // ---- ActivityService: never throws, limit clamped ----
  const brokenActivity = new ActivityService({
    create: (value: any) => value,
    save: async () => { throw new Error('relation "activity_logs" does not exist'); },
  } as any);
  await brokenActivity.record({ userId: 'u1', action: 'login' }); // must resolve, not throw

  let seenTake = 0;
  const listingActivity = new ActivityService({
    find: async ({ take }: any) => { seenTake = take; return []; },
  } as any);
  await listingActivity.list(100000);
  assert.strictEqual(seenTake, 500, 'limit clamped to 500');
  await listingActivity.list(0);
  assert.strictEqual(seenTake, 100, 'limit 0 falls back to 100');
  console.log('ActivityService: ok');

  // ---- SSE streaming ----
  assert.strictEqual(chunkAnswerWords('Total revenue is 95,490.').join(''), 'Total revenue is 95,490.');
  assert.deepStrictEqual(chunkAnswerWords(''), []);

  function fakeExchange() {
    const request: any = new EventEmitter();
    request.user = { id: 'analyst-1', email: 'n@test.dev', role: ANALYST };
    const response: any = new EventEmitter();
    response.headers = {};
    response.chunks = [];
    response.writableEnded = false;
    response.setHeader = (key: string, value: string) => { response.headers[key] = value; };
    response.flushHeaders = () => undefined;
    response.write = (chunk: string) => { response.chunks.push(chunk); return true; };
    response.end = () => { response.writableEnded = true; };
    return { request, response };
  }
  function parseEvents(raw: string) {
    return raw.split('\n\n').filter(Boolean).map((block) => {
      const [eventLine, dataLine] = block.split('\n');
      return { event: eventLine.replace('event: ', ''), data: JSON.parse(dataLine.replace('data: ', '')) };
    });
  }

  const answer = 'Your total revenue is 95,490 across 259 orders.';
  const fakeInsights: any = {
    askAi: async () => ({
      conversationId: 'conv-1', datasetId: 'ds-1', question: 'Revenue?',
      answer, intent: 'overview', evidence: {}, chart: null,
      source: 'fallback', sourceLabel: 'Generated from backend-calculated evidence',
      suggestedQuestions: [],
    }),
  };
  const ok = fakeExchange();
  await streamAskResponse(ok.request, ok.response, fakeInsights, {
    datasetId: 'ds-1', question: 'Revenue?',
  } as any);
  assert.strictEqual(ok.response.headers['Content-Type'], 'text/event-stream; charset=utf-8');
  assert.ok(String(ok.response.headers['Cache-Control']).includes('no-cache'));
  const events = parseEvents(ok.response.chunks.join(''));
  assert.strictEqual(events[0].event, 'meta');
  assert.strictEqual(events[0].data.source, 'fallback');
  assert.strictEqual(events[events.length - 1].event, 'done');
  assert.strictEqual(events[events.length - 1].data.answer, answer);
  const tokens = events.filter((e) => e.event === 'token');
  assert.ok(tokens.length > 3, 'answer streamed in multiple tokens');
  assert.strictEqual(tokens.map((e) => e.data.text).join(''), answer, 'tokens reassemble the answer');

  const failingInsights: any = {
    askAi: async () => {
      const { NotFoundException } = await import('@nestjs/common');
      throw new NotFoundException('Dataset not found.');
    },
  };
  const bad = fakeExchange();
  await streamAskResponse(bad.request, bad.response, failingInsights, {
    datasetId: 'missing', question: 'Revenue?',
  } as any);
  const errorEvents = parseEvents(bad.response.chunks.join(''));
  assert.strictEqual(errorEvents.length, 1);
  assert.strictEqual(errorEvents[0].event, 'error');
  assert.strictEqual(errorEvents[0].data.statusCode, 404);
  assert.ok(bad.response.writableEnded, 'response ended after error event');
  console.log('SSE ask stream: ok');

  // ---- Viewer seed: read-only account still gets readable sample data ----
  {
    const datasetRows: any[] = [];
    let recordCount = 0;
    const datasetsRepo: any = {
      find: async ({ where = {} }: any = {}) =>
        datasetRows.filter((row) => Object.entries(where).every(([k, v]) => row[k] === v)),
    };
    const dataSource: any = {
      transaction: async (work: any) =>
        work({
          create: (_entity: any, value: any) => ({ ...value }),
          save: async (a: any, b?: any) => {
            if (Array.isArray(b)) { recordCount += b.length; return b; }
            const saved = { ...a, id: 'seeded-dataset', createdAt: new Date() };
            datasetRows.push(saved);
            return saved;
          },
        }),
    };
    const workspaces: any = { ensureDefaultWorkspace: async () => ({ id: 'ws-1' }) };
    const datasets = new DatasetsService(datasetsRepo, {} as any, workspaces, dataSource);
    const viewerDatasets = await datasets.listMine('viewer-1', VIEWER);
    assert.strictEqual(viewerDatasets.length, 1, 'viewer gets seeded sample dataset');
    assert.ok(String(viewerDatasets[0].originalFileName).includes('read-only demo'));
    assert.ok(viewerDatasets[0].rowCount > 200, 'seeded dataset has real rows');
    assert.ok(recordCount > 200, 'seeded records persisted');
    const again = await datasets.listMine('viewer-1', VIEWER);
    assert.strictEqual(again.length, 1, 'seed happens once only');
    const analystDatasets = await datasets.listMine('analyst-1', ANALYST);
    assert.strictEqual(analystDatasets.length, 0, 'analyst is not auto-seeded');
    console.log('Viewer sample seed: ok');
  }

  // ---- OAuth: unconfigured providers report honestly, never fake ----
  {
    const config: any = { get: (_key: string, fallback?: string) => fallback };
    const oauth = new OAuthService(config, {} as any);
    assert.deepStrictEqual(oauth.providers(), { google: false, github: false });
    assert.throws(() => oauth.authorizationUrl('google'), /not set up/);
    const configured: any = {
      get: (key: string, fallback?: string) =>
        key.endsWith('_CLIENT_ID') ? 'cid' : key.endsWith('_CLIENT_SECRET') ? 'secret' : fallback,
    };
    const oauth2 = new OAuthService(configured, {} as any);
    assert.deepStrictEqual(oauth2.providers(), { google: true, github: true });
    assert.ok(oauth2.authorizationUrl('google').startsWith('https://accounts.google.com/'));
    assert.ok(oauth2.authorizationUrl('github').startsWith('https://github.com/login/oauth/authorize'));
    console.log('OAuth providers: ok');
  }

  console.log('roles-smoke: ALL CHECKS PASSED');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
