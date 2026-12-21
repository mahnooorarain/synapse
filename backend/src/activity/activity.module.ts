import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLog } from './activity-log.entity';
import { ActivityService } from './activity.service';

/**
 * Global so Auth/Datasets/Insights/Users can inject ActivityService with
 * @Optional() without import cycles (AuthModule already imports
 * UsersModule; the activity controller is registered in AuthModule for the
 * same reason). Registered once in AppModule.
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ActivityLog])],
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
