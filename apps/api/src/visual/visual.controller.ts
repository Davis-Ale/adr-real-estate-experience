import { Body, Controller, Get, Header, Inject, NotFoundException, Param, Post, Query, Req, StreamableFile, UseGuards } from '@nestjs/common';
import { OrganizationGuard } from '../security/organization.guard.js';
import { VisualGenerationService } from './visual-generation.service.js';

@Controller('organizations/:organizationId/experiences/:slug/visual')
@UseGuards(OrganizationGuard)
export class VisualController {
  constructor(@Inject(VisualGenerationService) private readonly visual: VisualGenerationService) {}
  @Post()
  generate(@Param('organizationId') organizationId: string, @Param('slug') slug: string, @Body() body: unknown, @Req() request: { principal: { sub: string } }) {
    return this.visual.generate(organizationId, slug, body, request.principal.sub);
  }
  @Get(':jobId')
  status(@Param('organizationId') organizationId: string, @Param('slug') slug: string, @Param('jobId') jobId: string) {
    return this.visual.status(organizationId, slug, jobId);
  }
  @Get(':jobId/artifact')
  @Header('Cache-Control', 'no-store')
  async artifact(@Param('organizationId') organizationId: string, @Param('slug') slug: string, @Param('jobId') jobId: string) {
    return new StreamableFile(await this.visual.artifact(organizationId, slug, jobId), { type: 'video/mp4', disposition: 'inline' });
  }
}

@Controller('experiences/:slug/generated')
export class GeneratedMediaController {
  constructor(@Inject(VisualGenerationService) private readonly visual: VisualGenerationService) {}
  @Get(':jobId')
  @Header('Cache-Control', 'no-store')
  async artifact(@Param('slug') slug: string, @Param('jobId') jobId: string, @Query('org') organizationSlug: string) {
    if (!organizationSlug) throw new NotFoundException();
    return new StreamableFile(await this.visual.publishedArtifact(slug, organizationSlug, jobId), { type: 'video/mp4', disposition: 'inline' });
  }
}
