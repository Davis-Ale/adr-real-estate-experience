import { GenerativeGateway } from './generative.gateway.js';
import { Module } from '@nestjs/common';
import { IntelligenceService } from './intelligence.service.js';

@Module({
  providers: [GenerativeGateway, IntelligenceService],
  exports: [IntelligenceService],
})
export class IntelligenceModule {}
