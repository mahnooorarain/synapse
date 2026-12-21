import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLog } from './activity/activity-log.entity';
import { ActivityModule } from './activity/activity.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuthModule } from './auth/auth.module';
import { DataRecord } from './datasets/data-record.entity';
import { Dataset } from './datasets/dataset.entity';
import { DatasetsModule } from './datasets/datasets.module';
import { Workspace } from './workspaces/workspace.entity';
import { WorkspaceMember } from './workspaces/workspace-member.entity';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { HealthController } from './health.controller';
import {
  AIConversation,
  AIMessage,
  Anomaly,
  Forecast,
  Recommendation,
  Report,
} from './insights/entities';
import { InsightsModule } from './insights/insights.module';
import { User } from './users/user.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        const sslEnabled = config.get<string>('DATABASE_SSL', 'true') === 'true';
        return {
          type: 'postgres' as const,
          // Supabase PostgreSQL connection string. Without it the API cannot
          // start — set DATABASE_URL in backend/.env (see .env.example).
          url: databaseUrl,
          entities: [
            User, Workspace, WorkspaceMember, Dataset, DataRecord,
            AIConversation, AIMessage, Forecast, Anomaly, Recommendation, Report,
            ActivityLog,
          ],
          // Off by default. Set DATABASE_SYNCHRONIZE=true only for first local
          // setup; production schema changes should use migrations.
          synchronize: config.get<string>('DATABASE_SYNCHRONIZE', 'false') === 'true',
          ssl: sslEnabled ? { rejectUnauthorized: false } : false,
          autoLoadEntities: true,
        };
      },
    }),
    AuthModule,
    WorkspacesModule,
    DatasetsModule,
    AnalyticsModule,
    // AI analyst, forecasting, anomalies, recommendations, reports.
    InsightsModule,
    // Activity log (global service; admin reads it via GET /activity).
    // NOTE: the new activity_logs table needs DATABASE_SYNCHRONIZE=true for
    // one backend start (then back to false) unless migrations are used.
    ActivityModule,
    // Still planned (see docs/ARCHITECTURE.md): NotificationsModule.
  ],
  controllers: [HealthController],
})
export class AppModule {}
