import apiClient from "./client"

export interface Company {
  id: number
  name: string
  color: string | null
  contracts_count?: number
  offers_count?: number
}

export interface Product {
  id: number
  company_id: number | null
  company?: { id: number; name: string; color: string | null } | null
  name: string
  /** Grids pre-selected when the product is enabled in an agency, per contract type. */
  default_auto_library_document_id: number | null
  default_vdi_library_document_id: number | null
  default_auto_grid?: { id: number; name: string } | null
  default_vdi_grid?: { id: number; name: string } | null
  offers_count?: number
}

export interface Offer {
  id: number
  agency_id: number
  company_id: number
  product_id: number
  /** Grid appended to the contract of an AUTO candidate / of a VDI candidate. */
  auto_library_document_id: number | null
  vdi_library_document_id: number | null
  company?: { id: number; name: string; color: string | null }
  product?: { id: number; name: string }
  auto_grid?: { id: number; name: string } | null
  vdi_grid?: { id: number; name: string } | null
}

export interface Agency {
  id: number
  uuid: string
  name: string
  status: "active" | "inactive"
  form_id: number | null
  role_id: number | null
  kyc_enabled: boolean
  form?: { id: number; title: string } | null
  role?: { id: number; name: string } | null
  offers?: Offer[]
  offers_count?: number
  candidates_count?: number
}

export interface OfferCell {
  company_id: number
  product_id: number
  auto_library_document_id: number | null
  vdi_library_document_id: number | null
}

export type ProductGrids = {
  default_auto_library_document_id?: number | null
  default_vdi_library_document_id?: number | null
}

export type SectionField = { name: string; label: string }

export type SectionKind = "base" | "auto" | "vdi"

export interface FormSectionsSummary {
  sections: { kind: SectionKind; id: number; title: string; fields_count: number; fields: SectionField[] }[]
  /** Field names asked in two sections that feed the same contract. */
  duplicates: { name: string; sections: string[] }[]
}

export interface ProductSection {
  product_id: number
  name: string
  form_id: number | null
  fields_count: number
  fields: SectionField[]
}

export type AgencyInput = Partial<Pick<Agency, "name" | "status" | "form_id" | "role_id" | "kyc_enabled">>

export const catalogApi = {
  // Companies
  async getCompanies(): Promise<Company[]> {
    const response = await apiClient.get("/api/companies")
    return response.data
  },

  async createCompany(data: { name: string; color?: string | null }): Promise<Company> {
    const response = await apiClient.post("/api/companies", data)
    return response.data
  },

  async updateCompany(id: number, data: { name?: string; color?: string | null }): Promise<Company> {
    const response = await apiClient.put(`/api/companies/${id}`, data)
    return response.data
  },

  async deleteCompany(id: number) {
    const response = await apiClient.delete(`/api/companies/${id}`)
    return response.data
  },

  /** Base path of a company's contract templates (used by FormContractManager). */
  companyContractsPath(companyId: number) {
    return `/api/companies/${companyId}/contracts`
  },

  // Products
  async getProducts(): Promise<Product[]> {
    const response = await apiClient.get("/api/products")
    return response.data
  },

  async createProduct(data: { company_id: number; name: string } & ProductGrids): Promise<Product> {
    const response = await apiClient.post("/api/products", data)
    return response.data
  },

  async updateProduct(
    id: number,
    data: { company_id?: number; name?: string } & ProductGrids,
  ): Promise<Product> {
    const response = await apiClient.put(`/api/products/${id}`, data)
    return response.data
  },

  async deleteProduct(id: number) {
    const response = await apiClient.delete(`/api/products/${id}`)
    return response.data
  },

  // Agencies
  async getAgencies(): Promise<Agency[]> {
    const response = await apiClient.get("/api/agencies")
    return response.data
  },

  async getAgency(id: number): Promise<Agency> {
    const response = await apiClient.get(`/api/agencies/${id}`)
    return response.data
  },

  async createAgency(data: AgencyInput): Promise<Agency> {
    const response = await apiClient.post("/api/agencies", data)
    return response.data
  },

  async updateAgency(id: number, data: AgencyInput): Promise<Agency> {
    const response = await apiClient.put(`/api/agencies/${id}`, data)
    return response.data
  },

  /** A4 recruiting poster (PDF) with the agency's QR code. */
  async downloadAgencyPoster(id: number): Promise<Blob> {
    const response = await apiClient.get(`/api/agencies/${id}/poster`, { responseType: "blob" })
    return response.data
  },

  async deleteAgency(id: number) {
    const response = await apiClient.delete(`/api/agencies/${id}`)
    return response.data
  },

  // Questionnaire sections
  async getFormSections(): Promise<FormSectionsSummary> {
    const response = await apiClient.get("/api/form-sections")
    return response.data
  },

  async getProductSections(companyId: number): Promise<ProductSection[]> {
    const response = await apiClient.get(`/api/companies/${companyId}/product-sections`)
    return response.data
  },

  /** Get or create the questions of a product sold for a company; returns the form to edit. */
  async ensureProductSection(companyId: number, productId: number): Promise<{ form_id: number }> {
    const response = await apiClient.post(`/api/companies/${companyId}/products/${productId}/section`)
    return response.data
  },

  /** Replace the agency's company × product matrix. */
  async syncOffers(agencyId: number, offers: OfferCell[]): Promise<Agency> {
    const response = await apiClient.put(`/api/agencies/${agencyId}/offers`, { offers })
    return response.data
  },
}

export default catalogApi
