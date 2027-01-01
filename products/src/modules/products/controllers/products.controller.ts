import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'

import { JwtAuthGuard } from '@core/auth'
import { AbilityGuard, Action, CheckAbility } from '@core/authorization'
import { Idempotent } from '@core/idempotency'

import { Subject } from '../../../auth/permissions'
import {
  AddStockDto,
  CreateProductDto,
  ListProductsQueryDto,
  UpdateProductDto
} from '../dto/product.dto'
import { Product } from '../entities/product.entity'
import { ProductsService } from '../services/products.service'

/** For people who signed in to Kuybi. What their role may do here: src/auth/permissions.ts */
@ApiTags('products')
@ApiBearerAuth()
@Controller('v1/products')
@UseGuards(JwtAuthGuard, AbilityGuard)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @CheckAbility({ action: Action.Read, subject: Subject.Product })
  @ApiOperation({ summary: 'List products by name' })
  list(@Query() query: ListProductsQueryDto): Promise<Product[]> {
    return this.products.list(query)
  }

  @Get(':id')
  @CheckAbility({ action: Action.Read, subject: Subject.Product })
  @ApiOperation({ summary: 'Get a product' })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<Product> {
    return this.products.get(id)
  }

  @Post()
  @Idempotent()
  @CheckAbility({ action: Action.Create, subject: Subject.Product })
  @ApiOperation({ summary: 'Add a product' })
  create(@Body() dto: CreateProductDto): Promise<Product> {
    return this.products.create(dto)
  }

  @Patch(':id')
  @CheckAbility({ action: Action.Update, subject: Subject.Product })
  @ApiOperation({ summary: 'Change the name or price' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto): Promise<Product> {
    return this.products.update(id, dto)
  }

  @Post(':id/stock')
  @HttpCode(HttpStatus.OK)
  @Idempotent()
  @CheckAbility({ action: Action.Update, subject: Subject.Product })
  @ApiOperation({ summary: 'Add to the stock' })
  addStock(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddStockDto): Promise<Product> {
    return this.products.addStock(id, dto)
  }
}
