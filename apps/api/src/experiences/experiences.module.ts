import { Module } from '@nestjs/common';
import { GeoModule } from '../geo/geo.module.js';
import { IntelligenceModule } from '../intelligence/intelligence.module.js';
import { ExperiencesController } from './experiences.controller.js';
import { ExperiencesService } from './experiences.service.js';

@Module({
  imports: [GeoModule, IntelligenceModule],
  controllers: [ExperiencesController],
  providers: [ExperiencesService],
  exports: [ExperiencesService],
})
export class ExperiencesModule {}
