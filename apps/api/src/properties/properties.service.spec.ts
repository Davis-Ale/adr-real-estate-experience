import { PropertiesService } from './properties.service.js';

describe('PropertiesService', () => {
  it('reads properties only inside the organization', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new PropertiesService({ property: { findMany } } as never);

    await service.findAll('org_a');

    expect(findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org_a' },
      orderBy: { createdAt: 'desc' },
    });
  });
});
