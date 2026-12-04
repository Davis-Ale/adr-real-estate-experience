import { BadRequestException, Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { ExperiencesService } from './experiences.service.js';

const slugSchema = z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

@Controller('experiences')
export class ExperiencesController {
  constructor(private readonly experiences: ExperiencesService) {}

  @Get(':organization/:slug')
  publishedForOrganization(@Param('organization') organization: string, @Param('slug') slug: string) {
    const parsedOrganization = slugSchema.safeParse(organization);
    const parsedSlug = slugSchema.safeParse(slug);
    if (!parsedOrganization.success || !parsedSlug.success) {
      throw new BadRequestException('Invalid request');
    }
    return this.experiences.publishedForOrganization(parsedOrganization.data, parsedSlug.data);
  }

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
