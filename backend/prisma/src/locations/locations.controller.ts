import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  LocationsService,
  type FlatLocation,
  type LocationNode,
} from './locations.service.js';
import { CreateLocationDto } from './dto/create-location.dto.js';
import { UpdateLocationDto } from './dto/update-location.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import { ROLE_NAMES } from '../roles/role.enum.js';
import { ok, type ApiResponse } from '../common/types/api-response.js';
import type { JwtAccessPayload } from '../auth/auth.service.js';

@ApiTags('locations')
@Controller('locations')
export class LocationsController {
  constructor(
    private readonly locationsService: LocationsService,
    private readonly auditLog: AuditLogService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List locations as a tree (default) or a flat list' })
  @ApiQuery({ name: 'flat', required: false, type: Boolean, description: 'Return a flat list' })
  async findAll(
    @Query('flat') flat?: string,
  ): Promise<ApiResponse<LocationNode[]> | ApiResponse<FlatLocation[]>> {
    if (flat === 'true') {
      return ok(await this.locationsService.findFlat());
    }
    return ok(await this.locationsService.findTree());
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one location' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ApiResponse<FlatLocation>> {
    return ok(await this.locationsService.findOne(id));
  }

  @Post()
  @Roles(ROLE_NAMES.ADMIN, ROLE_NAMES.STAFF)
  @ApiOperation({ summary: 'Create a location, optionally under a parent' })
  async create(
    @Body() dto: CreateLocationDto,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<ApiResponse<FlatLocation>> {
    const created = await this.locationsService.create(dto);
    await this.auditLog.record({
      userId: user.sub,
      action: 'location.create',
      entityType: 'Location',
      entityId: created.id,
      metadata: { name: created.name, parentId: created.parentId },
    });
    return ok(created);
  }

  @Patch(':id')
  @Roles(ROLE_NAMES.ADMIN, ROLE_NAMES.STAFF)
  @ApiOperation({ summary: 'Update a location, including moving it under another parent' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLocationDto,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<ApiResponse<FlatLocation>> {
    const before = await this.locationsService.findOne(id);
    const updated = await this.locationsService.update(id, dto);
    await this.auditLog.record({
      userId: user.sub,
      action: 'location.update',
      entityType: 'Location',
      entityId: id,
      metadata: {
        oldValues: { name: before.name, parentId: before.parentId },
        newValues: { name: updated.name, parentId: updated.parentId },
      },
    });
    return ok(updated);
  }

  @Delete(':id')
  @Roles(ROLE_NAMES.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a location (only when it has no items and no children)' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<void> {
    const location = await this.locationsService.findOne(id);
    await this.locationsService.remove(id);
    await this.auditLog.record({
      userId: user.sub,
      action: 'location.delete',
      entityType: 'Location',
      entityId: id,
      metadata: { name: location.name },
    });
  }
}
