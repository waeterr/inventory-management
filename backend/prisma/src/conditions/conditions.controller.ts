import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConditionsService, type ConditionWithCount } from './conditions.service.js';
import { CreateConditionDto } from './dto/create-condition.dto.js';
import { UpdateConditionDto } from './dto/update-condition.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import { ROLE_NAMES } from '../roles/role.enum.js';
import { ok, type ApiResponse } from '../common/types/api-response.js';
import type { JwtAccessPayload } from '../auth/auth.service.js';

@ApiTags('conditions')
@Controller('conditions')
export class ConditionsController {
  constructor(
    private readonly conditionsService: ConditionsService,
    private readonly auditLog: AuditLogService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all conditions with their item counts' })
  async findAll(): Promise<ApiResponse<ConditionWithCount[]>> {
    return ok(await this.conditionsService.findAll());
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one condition' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ApiResponse<ConditionWithCount>> {
    return ok(await this.conditionsService.findOne(id));
  }

  @Post()
  @Roles(ROLE_NAMES.ADMIN)
  @ApiOperation({ summary: 'Create a condition (administrator only)' })
  async create(
    @Body() dto: CreateConditionDto,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<ApiResponse<ConditionWithCount>> {
    const created = await this.conditionsService.create(dto);
    await this.auditLog.record({
      userId: user.sub,
      action: 'condition.create',
      entityType: 'Condition',
      entityId: created.id,
      metadata: { name: created.name },
    });
    return ok(created);
  }

  @Patch(':id')
  @Roles(ROLE_NAMES.ADMIN)
  @ApiOperation({ summary: 'Update a condition (administrator only)' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConditionDto,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<ApiResponse<ConditionWithCount>> {
    const before = await this.conditionsService.findOne(id);
    const updated = await this.conditionsService.update(id, dto);
    await this.auditLog.record({
      userId: user.sub,
      action: 'condition.update',
      entityType: 'Condition',
      entityId: id,
      metadata: {
        oldValues: { name: before.name, description: before.description },
        newValues: { name: updated.name, description: updated.description },
      },
    });
    return ok(updated);
  }
}
