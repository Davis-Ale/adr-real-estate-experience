import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { OrganizationGuard } from '../security/organization.guard.js';
import { OrganizationsService } from './organizations.service.js';

@Controller('organizations')
@UseGuards(OrganizationGuard)
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get(':organizationId')
  async find(@Param('organizationId') organizationId: string) {
    const organization = await this.organizations.findById(organizationId);
    if (!organization) {
      throw new NotFoundException();
    }
    return {
      ...organization,
      createdAt: organization.createdAt.toISOString(),
    };
  }
}
