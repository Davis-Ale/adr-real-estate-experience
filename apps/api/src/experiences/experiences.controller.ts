import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { publicSlugSchema, publicOrganizationSchema } from '@adr/validation';
import { readBody } from '../http/read-body.js';
import { ExperiencesService } from './experiences.service.js';

const slugSchema = publicSlugSchema;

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
  published(@Param('slug') slug: string, @Query('org') org: unknown) {
    return this.experiences.published(readBody(slugSchema, slug), readBody(publicOrganizationSchema, org));
  }

  @Post(':slug/profiles')
  createProfile(@Param('slug') slug: string, @Body() body: unknown, @Query('org') org: unknown) {
    return this.experiences.createProfile(readBody(slugSchema, slug), body, readBody(publicOrganizationSchema, org));
  }

  @Get(':slug/profiles/:token')
  profile(@Param('slug') slug: string, @Param('token') token: string, @Query('org') org: unknown) {
    return this.experiences.profile(readBody(slugSchema, slug), token, readBody(publicOrganizationSchema, org));
  }

  @Post(':slug/routes')
  route(@Param('slug') slug: string, @Body() body: unknown, @Query('org') org: unknown) {
    return this.experiences.route(readBody(slugSchema, slug), body, readBody(publicOrganizationSchema, org));
  }

  @Post(':slug/events')
  record(@Param('slug') slug: string, @Body() body: unknown, @Query('org') org: unknown) {
    return this.experiences.record(readBody(slugSchema, slug), body, readBody(publicOrganizationSchema, org));
  }
}
