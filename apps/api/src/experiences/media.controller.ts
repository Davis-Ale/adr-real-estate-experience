import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { OrganizationGuard } from '../security/organization.guard.js';
import { ExperiencesService } from './experiences.service.js';

@Controller('organizations/:organizationId/experiences/:slug/media')
@UseGuards(OrganizationGuard)
export class MediaController {
  constructor(private readonly experiences: ExperiencesService) {}

  @Post()
  approve(@Param('organizationId') organizationId: string, @Param('slug') slug: string, @Body() body: unknown, @Req() request: { principal: { sub: string } }) {
    return this.experiences.approveMedia(organizationId, slug, body, request.principal.sub);
  }
}
