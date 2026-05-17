import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { DeliveryJobsModule } from './delivery-jobs/delivery-jobs.module';

@Module({
  imports: [DatabaseModule, DeliveryJobsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
