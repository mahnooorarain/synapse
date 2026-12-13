import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Workspace } from './workspace.entity';
import { WorkspaceMember, WorkspaceRole } from './workspace-member.entity';

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectRepository(Workspace)
    private readonly workspacesRepository: Repository<Workspace>,
    @InjectRepository(WorkspaceMember)
    private readonly membersRepository: Repository<WorkspaceMember>,
  ) {}

  async create(userId: string, name: string): Promise<Workspace> {
    const workspace = await this.workspacesRepository.save(
      this.workspacesRepository.create({ name: name.trim(), ownerId: userId }),
    );
    await this.membersRepository.save(
      this.membersRepository.create({
        workspaceId: workspace.id,
        userId,
        role: WorkspaceRole.OWNER,
      }),
    );
    return workspace;
  }

  /** All workspaces the user owns or is a member of; creates a default one if none. */
  async listMine(userId: string): Promise<Workspace[]> {
    const memberships = await this.membersRepository.find({ where: { userId } });
    const memberWorkspaceIds = memberships.map((m) => m.workspaceId);
    const workspaces = await this.workspacesRepository
      .createQueryBuilder('workspace')
      .where('workspace.ownerId = :userId', { userId })
      .orWhere(
        memberWorkspaceIds.length > 0 ? 'workspace.id IN (:...ids)' : '1 = 0',
        { ids: memberWorkspaceIds },
      )
      .orderBy('workspace.createdAt', 'ASC')
      .getMany();

    if (workspaces.length === 0) {
      return [await this.create(userId, 'My Workspace')];
    }
    return workspaces;
  }

  async ensureDefaultWorkspace(userId: string): Promise<Workspace> {
    const [first] = await this.listMine(userId);
    return first;
  }

  async assertAccess(userId: string, workspaceId: string): Promise<Workspace> {
    const workspace = await this.workspacesRepository.findOne({ where: { id: workspaceId } });
    if (!workspace) throw new NotFoundException('Workspace not found.');
    if (workspace.ownerId === userId) return workspace;
    const membership = await this.membersRepository.findOne({
      where: { workspaceId, userId },
    });
    if (!membership) throw new ForbiddenException('You do not have access to this workspace.');
    return workspace;
  }
}
