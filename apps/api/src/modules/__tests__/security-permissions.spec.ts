import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {
  BASELINE_PERMISSIONS,
  PermissionRegistry,
} from '../../common/permissions/permission-registry';
import { CONTACTS_PERMISSIONS } from '../contacts';
import { PRODUCTS_PERMISSIONS } from '../products';
import { SALES_PERMISSIONS } from '../sales';
import { PURCHASES_PERMISSIONS } from '../purchases';
import { CRM_PERMISSIONS } from '../crm';
import { PRICING_PERMISSIONS } from '../pricing';
import { WEIGHBRIDGE_PERMISSIONS } from '../weighbridge';

interface DiscoveredAstRoute {
  file: string;
  controller: string;
  handler: string;
  method: string;
  fullPath: string;
  isPublic: boolean;
  isDevOnly: boolean;
  permissionCodes: string[];
  hasRateLimit: boolean;
}

const HTTP_DECORATORS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'All']);

function normalizePath(ctrlPath: string, methodPath: string): string {
  const joined = `/${ctrlPath}/${methodPath}`.replace(/\/+/g, '/');
  return joined.length > 1 && joined.endsWith('/') ? joined.slice(0, -1) : joined;
}

function getStringLiteral(node: ts.Expression | undefined): string {
  if (!node) return '';
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return '';
}

function extractDecoratorInfo(decorators: readonly ts.Decorator[] | undefined) {
  let controllerPath: string | null = null;
  let httpMethod: string | null = null;
  let methodPath = '';
  let isPublic = false;
  let isDevOnly = false;
  let hasRateLimit = false;
  const permissionCodes: string[] = [];

  for (const dec of decorators ?? []) {
    const expr = dec.expression;
    if (!ts.isCallExpression(expr) || !ts.isIdentifier(expr.expression)) continue;
    const name = expr.expression.text;
    const args = expr.arguments;

    if (name === 'Controller') {
      controllerPath = getStringLiteral(args[0]);
    } else if (HTTP_DECORATORS.has(name)) {
      httpMethod = name.toUpperCase();
      methodPath = getStringLiteral(args[0]);
    } else if (name === 'Public') {
      isPublic = true;
    } else if (name === 'RateLimit') {
      hasRateLimit = true;
    } else if (name === 'UseGuards') {
      for (const arg of args) {
        if (ts.isIdentifier(arg) && arg.text === 'DevOnlyGuard') {
          isDevOnly = true;
        }
      }
    } else if (name === 'RequirePermission') {
      for (const arg of args) {
        if (ts.isStringLiteral(arg) && arg.text !== 'any' && arg.text !== 'all') {
          permissionCodes.push(arg.text);
        } else if (ts.isArrayLiteralExpression(arg)) {
          for (const elem of arg.elements) {
            if (ts.isStringLiteral(elem)) {
              permissionCodes.push(elem.text);
            }
          }
        }
      }
    }
  }

  return {
    controllerPath,
    httpMethod,
    methodPath,
    isPublic,
    isDevOnly,
    permissionCodes,
    hasRateLimit,
  };
}

function walkControllers(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === '_template' ||
        entry.name === '__tests__' ||
        entry.name === 'node_modules'
      ) {
        continue;
      }
      results.push(...walkControllers(full));
    } else if (entry.name.endsWith('.controller.ts')) {
      results.push(full);
    }
  }
  return results;
}

function scanAllControllerRoutes(srcRoot: string): DiscoveredAstRoute[] {
  const routes: DiscoveredAstRoute[] = [];
  for (const file of walkControllers(srcRoot)) {
    const sourceText = fs.readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true);
    const relFile = path.relative(srcRoot, file).replace(/\\/g, '/');

    sf.forEachChild((node) => {
      if (!ts.isClassDeclaration(node) || !node.name) return;
      const classDecs = ts.getDecorators(node);
      const classInfo = extractDecoratorInfo(classDecs);
      if (classInfo.controllerPath === null) return;

      for (const member of node.members) {
        if (!ts.isMethodDeclaration(member) || !member.name) continue;
        const memberInfo = extractDecoratorInfo(ts.getDecorators(member));
        if (!memberInfo.httpMethod) continue;

        routes.push({
          file: relFile,
          controller: node.name.text,
          handler: member.name.getText(sf),
          method: memberInfo.httpMethod,
          fullPath: normalizePath(classInfo.controllerPath, memberInfo.methodPath),
          isPublic: classInfo.isPublic || memberInfo.isPublic,
          isDevOnly: classInfo.isDevOnly || memberInfo.isDevOnly,
          permissionCodes: memberInfo.permissionCodes,
          hasRateLimit: memberInfo.hasRateLimit,
        });
      }
    });
  }

  return routes;
}

describe('Structural Security & Permission Registry Audit (H1)', () => {
  const srcRoot = path.resolve(__dirname, '../..');
  let allRoutes: DiscoveredAstRoute[] = [];

  beforeAll(() => {
    PermissionRegistry.reset();
    PermissionRegistry.registerPermissions(BASELINE_PERMISSIONS);
    PermissionRegistry.registerPermissions(CONTACTS_PERMISSIONS);
    PermissionRegistry.registerPermissions(PRODUCTS_PERMISSIONS);
    PermissionRegistry.registerPermissions(SALES_PERMISSIONS);
    PermissionRegistry.registerPermissions(PURCHASES_PERMISSIONS);
    PermissionRegistry.registerPermissions(CRM_PERMISSIONS);
    PermissionRegistry.registerPermissions(PRICING_PERMISSIONS);
    PermissionRegistry.registerPermissions(WEIGHBRIDGE_PERMISSIONS);

    allRoutes = scanAllControllerRoutes(srcRoot);
  });

  it('registers all required H1 module & system permissions cleanly', () => {
    const codes = new Set(PermissionRegistry.getAllPermissionCodes());
    const expectedRequired = [
      'contact.read',
      'contact.create',
      'contact.update',
      'contact.delete',
      'product.read',
      'product.create',
      'product.update',
      'product.delete',
      'sale.read',
      'sale.create',
      'sale.update',
      'purchase.read',
      'purchase.create',
      'purchase.update',
      'crm.read',
      'crm.create',
      'crm.update',
      'pricing.read',
      'pricing.create',
      'weighbridge.read',
      'weighbridge.create',
      'weighbridge.update',
      'weighbridge.delete',
      'company.read',
      'company.manage',
    ];

    for (const code of expectedRequired) {
      expect(codes.has(code)).toBe(true);
    }
  });

  it('enforces @RequirePermission with registered codes on EVERY non-@Public route across business modules', () => {
    const guardedControllers = new Set([
      'ContactsController',
      'ProductsController',
      'SalesController',
      'PurchasesController',
      'CrmController',
      'PricingController',
      'WeighbridgeController',
      'SettingsController',
    ]);

    const businessRoutes = allRoutes.filter((r) => guardedControllers.has(r.controller));
    expect(businessRoutes.length).toBeGreaterThan(20);

    for (const route of businessRoutes) {
      if (route.isPublic) continue;

      expect(route.permissionCodes.length).toBeGreaterThan(0);
      for (const code of route.permissionCodes) {
        expect(PermissionRegistry.isRegistered(code)).toBe(true);
      }
    }
  });

  it('removes @Public from GET /v1/settings/official-invoice/:orderId and enforces sale.read', () => {
    const officialRoute = allRoutes.find(
      (r) => r.method === 'GET' && r.fullPath === '/v1/settings/official-invoice/:orderId',
    );
    expect(officialRoute).toBeDefined();
    expect(officialRoute!.isPublic).toBe(false);
    expect(officialRoute!.permissionCodes).toContain('sale.read');
  });

  it('matches the strict production @Public allowlist and enforces @RateLimit on customer token routes', () => {
    const publicRoutes = allRoutes.filter((r) => r.isPublic);

    const prodPublicSignatures = publicRoutes
      .filter((r) => !r.isDevOnly)
      .map((r) => `${r.method} ${r.fullPath}`)
      .sort();

    const devPublicSignatures = publicRoutes
      .filter((r) => r.isDevOnly)
      .map((r) => `${r.method} ${r.fullPath}`)
      .sort();

    expect(prodPublicSignatures).toEqual([
      'GET /health/live',
      'GET /health/ready',
      'GET /v1/portal/orders/:identifier',
      'GET /v1/public/databases',
      'GET /v1/public/tenant-by-host',
      'GET /v1/settings/official-invoice/shared/:token',
      'POST /v1/auth/login',
      'POST /v1/auth/refresh',
    ]);

    expect(devPublicSignatures).toEqual(['GET /v1/dev/tenant-info']);

    const customerTokenRoutes = publicRoutes.filter(
      (r) =>
        r.fullPath === '/v1/portal/orders/:identifier' ||
        r.fullPath === '/v1/settings/official-invoice/shared/:token',
    );
    expect(customerTokenRoutes).toHaveLength(2);
    for (const route of customerTokenRoutes) {
      expect(route.hasRateLimit).toBe(true);
    }
  });
});
