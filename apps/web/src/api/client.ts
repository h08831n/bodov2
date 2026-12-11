import type {
  Contact,
  CreateContactInput,
  UpdateContactInput,
  Product,
  CreateProductInput,
  UpdateProductInput,
  ProductTemplate,
  CreateProductTemplateInput,
  UpdateProductTemplateInput,
  ProductCategory,
  CreateProductCategoryInput,
  ProductAttribute,
  Uom,
  SupplierInfo,
  CreateSupplierInfoInput,
  SaleOrder,
  CreateSaleOrderInput,
  UpdateSaleOrderInput,
  TransitionStageInput,
  PurchaseOrder,
  CreatePurchaseOrderInput,
  UpdatePurchaseOrderInput,
  TransitionPurchaseStageInput,
  PurchaseSaleAllocation,
  CreateAllocationInput,
  SourcingInquiry,
  CreateSourcingInquiryInput,
  CrmLead,
  CreateCrmLeadInput,
  UpdateCrmLeadInput,
  TransitionCrmStageInput,
  CrmLeadListQuery,
  DailyPrice,
  BatchCreateDailyPriceInput,
  CopyYesterdayPricesInput,
  DailyPriceListQuery,
  PortalOrderView,
  CompanySettings,
  UpdateCompanySettingsInput,
  OfficialInvoiceView,
  CreateInvoiceShareLinkInput,
  InvoiceShareLinkCreated,
  InvoiceShareLinkSummary,
  CreatePortalLinkInput,
  PortalLinkCreated,
  SalesCurrencyReportItem,
  CrmPipelineMetrics,
  WeighbridgeSlip,
  CreateWeighbridgeSlipInput,
  UpdateWeighbridgeSlipInput,
  WeighbridgeListQuery,
} from '@bodo/contracts';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

function getActiveDb(): string {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('bodo_active_db') || 'erp_dev';
  }
  return 'erp_dev';
}

function getAuthToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('bodo_auth_token');
  }
  return null;
}

async function request<T>(path: string, options: RequestInit = {}, customDb?: string): Promise<T> {
  const db = customDb || getActiveDb();
  const token = getAuthToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Database': db,
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorData: { message?: string; error?: string };
    try {
      errorData = (await response.json()) as { message?: string; error?: string };
    } catch {
      errorData = { message: response.statusText };
    }
    throw new Error(errorData.message || errorData.error || 'خطا در برقراری ارتباط با سرور');
  }

  return response.json();
}

export const api = {
  // Auth
  auth: {
    login: async (database: string, username: string, password: string) => {
      const res = await request<{ accessToken: string; user: { id: string; username: string } }>(
        '/v1/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        },
        database,
      );
      if (typeof window !== 'undefined' && res.accessToken) {
        localStorage.setItem('bodo_auth_token', res.accessToken);
        localStorage.setItem('bodo_active_db', database);
      }
      return res;
    },
    logout: async () => {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('bodo_auth_token');
      }
    },
  },

  // Contacts
  contacts: {
    list: (params?: { type?: string; search?: string }) => {
      const query = new URLSearchParams();
      if (params?.type) query.append('type', params.type);
      if (params?.search) query.append('search', params.search);
      const q = query.toString();
      return request<Contact[]>(`/v1/contacts${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<Contact>(`/v1/contacts/${id}`),
    create: (data: CreateContactInput) =>
      request<Contact>('/v1/contacts', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: UpdateContactInput) =>
      request<Contact>(`/v1/contacts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/v1/contacts/${id}`, {
        method: 'DELETE',
      }),
  },

  // Products (Odoo 17 Templates, Categories, Attributes, Variants)
  products: {
    // Templates
    listTemplates: (params?: { search?: string; categoryId?: string }) => {
      const query = new URLSearchParams();
      if (params?.search) query.append('search', params.search);
      if (params?.categoryId) query.append('categoryId', params.categoryId);
      const q = query.toString();
      return request<ProductTemplate[]>(`/v1/products/templates${q ? `?${q}` : ''}`);
    },
    getTemplate: (id: string) => request<ProductTemplate>(`/v1/products/templates/${id}`),
    createTemplate: (data: CreateProductTemplateInput) =>
      request<ProductTemplate>('/v1/products/templates', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateTemplate: (id: string, data: UpdateProductTemplateInput) =>
      request<ProductTemplate>(`/v1/products/templates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    deleteTemplate: (id: string) =>
      request<{ success: boolean }>(`/v1/products/templates/${id}`, {
        method: 'DELETE',
      }),

    // Categories & Attributes
    listCategories: () => request<ProductCategory[]>('/v1/products/categories'),
    createCategory: (data: CreateProductCategoryInput) =>
      request<ProductCategory>('/v1/products/categories', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    listAttributes: () => request<ProductAttribute[]>('/v1/products/attributes'),
    listUoms: () => request<Uom[]>('/v1/products/uoms'),

    // Suppliers
    addSupplier: (data: CreateSupplierInfoInput) =>
      request<SupplierInfo>('/v1/products/suppliers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    removeSupplier: (id: string) =>
      request<{ success: boolean }>(`/v1/products/suppliers/${id}`, {
        method: 'DELETE',
      }),

    // Variants
    list: (params?: { category?: string; mill?: string; search?: string; templateId?: string }) => {
      const query = new URLSearchParams();
      if (params?.category) query.append('category', params.category);
      if (params?.mill) query.append('mill', params.mill);
      if (params?.search) query.append('search', params.search);
      if (params?.templateId) query.append('templateId', params.templateId);
      const q = query.toString();
      return request<Product[]>(`/v1/products${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<Product>(`/v1/products/${id}`),
    create: (data: CreateProductInput) =>
      request<Product>('/v1/products', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: UpdateProductInput) =>
      request<Product>(`/v1/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/v1/products/${id}`, {
        method: 'DELETE',
      }),
  },

  // Sales
  sales: {
    list: (params?: {
      stage?: string;
      customerId?: string;
      currencyCode?: string;
      search?: string;
    }) => {
      const query = new URLSearchParams();
      if (params?.stage) query.append('stage', params.stage);
      if (params?.customerId) query.append('customerId', params.customerId);
      if (params?.currencyCode) query.append('currencyCode', params.currencyCode);
      if (params?.search) query.append('search', params.search);
      const q = query.toString();
      return request<SaleOrder[]>(`/v1/sales/quotations${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<SaleOrder>(`/v1/sales/quotations/${id}`),
    create: (data: CreateSaleOrderInput) =>
      request<SaleOrder>('/v1/sales/quotations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: UpdateSaleOrderInput) =>
      request<SaleOrder>(`/v1/sales/quotations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    transitionStage: (id: string, data: TransitionStageInput) =>
      request<SaleOrder>(`/v1/sales/quotations/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    confirm: (id: string) =>
      request<SaleOrder>(`/v1/sales/quotations/${id}/confirm`, {
        method: 'POST',
      }),
    createPortalLink: (id: string, data?: CreatePortalLinkInput) =>
      request<PortalLinkCreated>(`/v1/sales/quotations/${id}/portal-link`, {
        method: 'POST',
        body: JSON.stringify(data ?? {}),
      }),
    revokePortalLink: (id: string) =>
      request<{ success: boolean }>(`/v1/sales/quotations/${id}/portal-link`, {
        method: 'DELETE',
      }),
    getCurrencyReport: (currencyCode?: string) => {
      const q = currencyCode ? `?currencyCode=${encodeURIComponent(currencyCode)}` : '';
      return request<SalesCurrencyReportItem[]>(`/v1/sales/reports/by-currency${q}`);
    },
  },

  // Purchases & Allocations
  purchases: {
    list: (params?: { stage?: string; vendorId?: string; search?: string; inquiryId?: string }) => {
      const query = new URLSearchParams();
      if (params?.stage) query.append('stage', params.stage);
      if (params?.vendorId) query.append('vendorId', params.vendorId);
      if (params?.search) query.append('search', params.search);
      if (params?.inquiryId) query.append('inquiryId', params.inquiryId);
      const q = query.toString();
      return request<PurchaseOrder[]>(`/v1/purchases/orders${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<PurchaseOrder>(`/v1/purchases/orders/${id}`),
    create: (data: CreatePurchaseOrderInput) =>
      request<PurchaseOrder>('/v1/purchases/orders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: UpdatePurchaseOrderInput) =>
      request<PurchaseOrder>(`/v1/purchases/orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    transitionStage: (id: string, stage: TransitionPurchaseStageInput['stage']) =>
      request<PurchaseOrder>(`/v1/purchases/orders/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ stage }),
      }),
    listAllocations: (params?: { saleOrderLineId?: string; purchaseOrderLineId?: string }) => {
      const query = new URLSearchParams();
      if (params?.saleOrderLineId) query.append('saleOrderLineId', params.saleOrderLineId);
      if (params?.purchaseOrderLineId)
        query.append('purchaseOrderLineId', params.purchaseOrderLineId);
      const q = query.toString();
      return request<PurchaseSaleAllocation[]>(`/v1/purchases/allocations${q ? `?${q}` : ''}`);
    },
    allocate: (data: CreateAllocationInput) =>
      request<PurchaseSaleAllocation>('/v1/purchases/allocations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    releaseAllocation: (id: string, notes?: string) =>
      request<PurchaseSaleAllocation>(`/v1/purchases/allocations/${id}/release`, {
        method: 'POST',
        body: JSON.stringify({ allocationId: id, notes }),
      }),
    listInquiries: (params?: { stage?: string; search?: string }) => {
      const query = new URLSearchParams();
      if (params?.stage) query.append('stage', params.stage);
      if (params?.search) query.append('search', params.search);
      const q = query.toString();
      return request<SourcingInquiry[]>(`/v1/purchases/inquiries${q ? `?${q}` : ''}`);
    },
    getInquiry: (id: string) => request<SourcingInquiry>(`/v1/purchases/inquiries/${id}`),
    createInquiry: (data: CreateSourcingInquiryInput) =>
      request<SourcingInquiry>('/v1/purchases/inquiries', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  // CRM Pipeline
  crm: {
    list: (params?: CrmLeadListQuery) => {
      const query = new URLSearchParams();
      if (params?.stage) query.append('stage', params.stage);
      if (params?.salespersonId) query.append('salespersonId', params.salespersonId);
      if (params?.contactId) query.append('contactId', params.contactId);
      if (params?.search) query.append('search', params.search);
      if (params?.limit) query.append('limit', String(params.limit));
      const q = query.toString();
      return request<CrmLead[]>(`/v1/crm/leads${q ? `?${q}` : ''}`);
    },
    get: (id: string) => request<CrmLead>(`/v1/crm/leads/${id}`),
    create: (data: CreateCrmLeadInput) =>
      request<CrmLead>('/v1/crm/leads', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: UpdateCrmLeadInput) =>
      request<CrmLead>(`/v1/crm/leads/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    transitionStage: (id: string, data: TransitionCrmStageInput) =>
      request<CrmLead>(`/v1/crm/leads/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    convertToQuotation: (id: string) =>
      request<{ lead: CrmLead; quotation: SaleOrder }>(`/v1/crm/leads/${id}/create-quotation`, {
        method: 'POST',
      }),
    getPipelineMetrics: () => request<CrmPipelineMetrics>('/v1/crm/leads/pipeline-metrics'),
  },

  // Daily Pricing
  pricing: {
    list: (params?: DailyPriceListQuery) => {
      const query = new URLSearchParams();
      if (params?.date) query.append('date', params.date);
      if (params?.category) query.append('category', params.category);
      if (params?.mill) query.append('mill', params.mill);
      if (params?.search) query.append('search', params.search);
      const q = query.toString();
      return request<DailyPrice[]>(`/v1/pricing/daily${q ? `?${q}` : ''}`);
    },
    batchCreate: (data: BatchCreateDailyPriceInput) =>
      request<DailyPrice[]>('/v1/pricing/daily/batch', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    copyYesterday: (data: CopyYesterdayPricesInput) =>
      request<DailyPrice[]>('/v1/pricing/daily/copy-yesterday', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    getHistory: (productName: string, mill?: string, limit?: number) => {
      const query = new URLSearchParams();
      query.append('productName', productName);
      if (mill) query.append('mill', mill);
      if (limit) query.append('limit', String(limit));
      return request<DailyPrice[]>(`/v1/pricing/daily/history?${query.toString()}`);
    },
  },

  // Customer Portal (PAGE-PORT-01)
  portal: {
    getOrder: (token: string) => request<PortalOrderView>(`/v1/portal/orders/${token}`),
  },

  // Settings & Official Invoice (PAGE-SET-01)
  settings: {
    getCompany: () => request<CompanySettings>('/v1/settings/company'),
    updateCompany: (data: UpdateCompanySettingsInput) =>
      request<CompanySettings>('/v1/settings/company', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    uploadLogo: async (file: File) => {
      const db = getActiveDb();
      const token = getAuthToken();
      const formData = new FormData();
      formData.append('file', file);
      const headers: Record<string, string> = { 'X-Database': db };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${API_BASE}/v1/settings/company/logo`, {
        method: 'POST',
        headers,
        body: formData,
      });
      if (!res.ok) throw new Error('خطا در بارگذاری لوگو');
      return res.json() as Promise<CompanySettings>;
    },
    getLogoObjectUrl: async (): Promise<string | null> => {
      const db = getActiveDb();
      const token = getAuthToken();
      const headers: Record<string, string> = { 'X-Database': db };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${API_BASE}/v1/settings/company/logo`, { headers });
      if (!res.ok) return null;
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },
    getOfficialInvoice: (orderId: string) =>
      request<OfficialInvoiceView>(`/v1/settings/official-invoice/${orderId}`),
    createInvoiceShareLink: (orderId: string, data?: CreateInvoiceShareLinkInput) =>
      request<InvoiceShareLinkCreated>(`/v1/settings/official-invoice/${orderId}/share`, {
        method: 'POST',
        body: JSON.stringify(data ?? {}),
      }),
    listInvoiceShareLinks: (orderId: string) =>
      request<InvoiceShareLinkSummary[]>(`/v1/settings/official-invoice/${orderId}/shares`),
    revokeInvoiceShareLink: (shareId: string) =>
      request<{ success: boolean }>(`/v1/settings/official-invoice/shares/${shareId}`, {
        method: 'DELETE',
      }),
    getSharedOfficialInvoice: (token: string) =>
      request<OfficialInvoiceView>(`/v1/settings/official-invoice/shared/${token}`),
  },

  // Weighbridge (قبوض باسکول آهن‌آلات)
  weighbridge: {
    list: (query?: WeighbridgeListQuery) => {
      const q = new URLSearchParams();
      if (query?.search) q.append('search', query.search);
      if (query?.saleOrderId) q.append('saleOrderId', query.saleOrderId);
      if (query?.customerId) q.append('customerId', query.customerId);
      if (query?.limit) q.append('limit', String(query.limit));
      if (query?.cursor) q.append('cursor', query.cursor);
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return request<{ items: WeighbridgeSlip[]; nextCursor: string | null }>(
        `/v1/weighbridge${queryStr}`,
      );
    },
    getById: (id: string) => request<WeighbridgeSlip>(`/v1/weighbridge/${id}`),
    getByOrder: (orderId: string) =>
      request<WeighbridgeSlip[]>(`/v1/weighbridge/by-order/${orderId}`),
    create: (data: CreateWeighbridgeSlipInput) =>
      request<WeighbridgeSlip>('/v1/weighbridge', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: UpdateWeighbridgeSlipInput) =>
      request<WeighbridgeSlip>(`/v1/weighbridge/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<{ success: boolean; message: string }>(`/v1/weighbridge/${id}`, {
        method: 'DELETE',
      }),
  },

  // Databases
  databases: {
    list: () => request<{ databases: Array<{ name: string; status: string }> }>('/v1/databases'),
  },
};
