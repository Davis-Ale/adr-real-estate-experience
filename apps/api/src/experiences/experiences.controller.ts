import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ExperiencesService } from './experiences.service.js';

@Controller('experiences')
export class ExperiencesController {
  constructor(private readonly experiences: ExperiencesService) {}

  @Get(':slug')
  published(@Param('slug') slug: string) {
    return this.experiences.published(slug);
  }

  @Post(':slug/profiles')
  createProfile(@Param('slug') slug: string, @Body() body: unknown) {
    return this.experiences.createProfile(slug, body);
  }

  @Get(':slug/profiles/:token')
  profile(@Param('slug') slug: string, @Param('token') token: string) {
    return this.experiences.profile(slug, token);
  }

  @Post(':slug/routes')
  route(@Param('slug') slug: string, @Body() body: unknown) {
    return this.experiences.route(slug, body);
  }

  @Post(':slug/events')
  record(@Param('slug') slug: string, @Body() body: unknown) {
    return this.experiences.record(slug, body);
  }
}
