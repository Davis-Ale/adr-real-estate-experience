import { MediaController } from './media.controller.js';
import { VisualController, GeneratedMediaController } from '../visual/visual.controller.js';
import { VisualGenerationService } from '../visual/visual-generation.service.js';
import { Module } from '@nestjs/common';
import { GeoModule } from '../geo/geo.module.js';
import { IntelligenceModule } from '../intelligence/intelligence.module.js';
import { ExperiencesController } from './experiences.controller.js';
import { ExperiencesService } from './experiences.service.js';

@Module({
  imports: [GeoModule, IntelligenceModule],
  controllers: [ExperiencesController, MediaController, VisualController, GeneratedMediaController],
  providers: [ExperiencesService, VisualGenerationService],
  exports: [ExperiencesService],
})
export class ExperiencesModule {}
