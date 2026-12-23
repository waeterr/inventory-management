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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoriesService, type CategoryWithCount } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import { CategoryQueryDto } from './dto/category-query.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import { ROLE_NAMES } from '../roles/role.enum.js';
import { ok, paginated, type ApiResponse, type PaginatedApiResponse } from '../common/types/api-response.js';
import type { JwtAccessPayload } from '../auth/auth.service.js';

@ApiTags('categories')
@Controller('categories')
export class CategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly auditLog: AuditLogService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List categories with item counts (paginated, searchable)' })
  async findAll(
    @Query() query: CategoryQueryDto,
  ): Promise<PaginatedApiResponse<CategoryWithCount>> {
    const { items, meta } = await this.categoriesService.findAll(query);
    return paginated(items, meta);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one category' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ApiResponse<CategoryWithCount>> {
    return ok(await this.categoriesService.findOne(id));
  }

  @Post()
  @Roles(ROLE_NAMES.ADMIN, ROLE_NAMES.STAFF)
  @ApiOperation({ summary: 'Create a category' })
  async create(
    @Body() dto: CreateCategoryDto,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<ApiResponse<CategoryWithCount>> {
    const created = await this.categoriesService.create(dto);
    await this.auditLog.record({
      userId: user.sub,
      action: 'category.create',
      entityType: 'Category',
      entityId: created.id,
      metadata: { name: created.name },
    });
    return ok(created);
  }

  @Patch(':id')
  @Roles(ROLE_NAMES.ADMIN, ROLE_NAMES.STAFF)
  @ApiOperation({ summary: 'Update a category' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<ApiResponse<CategoryWithCount>> {
    const before = await this.categoriesService.findOne(id);
    const updated = await this.categoriesService.update(id, dto);
    await this.auditLog.record({
      userId: user.sub,
      action: 'category.update',
      entityType: 'Category',
      entityId: id,
      metadata: {
        oldValues: { name: before.name, description: before.description },
        newValues: { name: updated.name, description: updated.description },
      },
    });
    return ok(updated);
  }

  @Delete(':id')
  @Roles(ROLE_NAMES.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a category (administrator only, only if unused)' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtAccessPayload,
  ): Promise<void> {
    const category = await this.categoriesService.findOne(id);
    await this.categoriesService.remove(id);
    await this.auditLog.record({
      userId: user.sub,
      action: 'category.delete',
      entityType: 'Category',
      entityId: id,
      metadata: { name: category.name },
    });
  }
}
