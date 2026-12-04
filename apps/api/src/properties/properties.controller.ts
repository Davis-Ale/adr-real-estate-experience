import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { OrganizationGuard } from '../security/organization.guard.js';
import { PropertiesService } from './properties.service.js';

@Controller('organizations/:organizationId/properties')
@UseGuards(OrganizationGuard)
export class PropertiesController {
  constructor(private readonly properties: PropertiesService) {}

  @Get()
  list(@Param('organizationId') organizationId: string) {
    return this.properties.findAll(organizationId);
  }

  @Get(':id')
  async find(@Param('organizationId') organizationId: string, @Param('id') id: string) {
    const property = await this.properties.findById(organizationId, id);
    if (!property) {
      throw new NotFoundException();
    }
    return property;
  }
}
