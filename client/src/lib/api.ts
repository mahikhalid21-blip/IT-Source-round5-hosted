// API client for backend communication

const API_BASE = "/api";

interface ApiError {
  error: string;
}

// Helper to create fetch options with credentials included
function fetchOptions(options: RequestInit = {}): RequestInit {
  return {
    ...options,
    credentials: 'include', // Always include cookies for session auth
  };
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error: ApiError = await response.json().catch(() => ({
      error: "Network error occurred"
    }));
    throw new Error(error.error);
  }
  return response.json();
}

export const api = {
  // ============================================================================
  // AUTHENTICATION
  // ============================================================================
  
  auth: {
    login: async (username: string, password: string, rememberMe: boolean = false) => {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, password, rememberMe }),
      });
      return handleResponse<{ user: any }>(response);
    },
  },

  // ============================================================================
  // TENANTS
  // ============================================================================

  tenants: {
    getAll: async () => {
      const response = await fetch(`${API_BASE}/tenants`);
      return handleResponse<any[]>(response);
    },
    
    getOne: async (id: string) => {
      const response = await fetch(`${API_BASE}/tenants/${id}`);
      return handleResponse<any>(response);
    },
    
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/tenants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    update: async (id: string, data: any) => {
      const response = await fetch(`${API_BASE}/tenants/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    delete: async (id: string) => {
      const response = await fetch(`${API_BASE}/tenants/${id}`, {
        method: "DELETE",
      });
      return handleResponse<{ success: boolean }>(response);
    },
  },

  // ============================================================================
  // ENGINEERS
  // ============================================================================

  engineers: {
    getAll: async () => {
      const response = await fetch(`${API_BASE}/engineers`);
      return handleResponse<any[]>(response);
    },
    
    getStats: async (engineerId: string) => {
      const response = await fetch(`${API_BASE}/engineers/${engineerId}/stats`);
      return handleResponse<any>(response);
    },
    
    getAuthorizedForCompany: async (companyId: string) => {
      const response = await fetch(`${API_BASE}/companies/${companyId}/authorized-engineers`);
      return handleResponse<any[]>(response);
    },

    assignToCompany: async (engineerId: string, companyId: string) => {
      const response = await fetch(`${API_BASE}/engineers/${engineerId}/companies/${companyId}`, {
        method: "POST",
      });
      return handleResponse<any>(response);
    },

    removeFromCompany: async (engineerId: string, companyId: string) => {
      const response = await fetch(`${API_BASE}/engineers/${engineerId}/companies/${companyId}`, {
        method: "DELETE",
      });
      return handleResponse<any>(response);
    },
  },

  // ============================================================================
  // ENGINEER RATINGS
  // ============================================================================

  engineerRatings: {
    get: async (ticketId: string) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/engineer-rating`);
      return handleResponse<any>(response);
    },
    
    create: async (ticketId: string, data: any) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/engineer-rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
  },

  // ============================================================================
  // USERS
  // ============================================================================

  users: {
    getAll: async (tenantId?: string) => {
      const url = tenantId 
        ? `${API_BASE}/users?tenantId=${tenantId}`
        : `${API_BASE}/users`;
      const response = await fetch(url);
      return handleResponse<any[]>(response);
    },
    
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    update: async (id: string, data: any) => {
      const response = await fetch(`${API_BASE}/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    delete: async (id: string) => {
      const response = await fetch(`${API_BASE}/users/${id}`, {
        method: "DELETE",
      });
      return handleResponse<{ success: boolean }>(response);
    },
  },

  // ============================================================================
  // DEVICES
  // ============================================================================

  devices: {
    getAll: async (tenantId: string) => {
      const response = await fetch(`${API_BASE}/devices?tenantId=${tenantId}`);
      return handleResponse<any[]>(response);
    },
    
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/devices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    update: async (id: string, data: any) => {
      const response = await fetch(`${API_BASE}/devices/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    delete: async (id: string) => {
      const response = await fetch(`${API_BASE}/devices/${id}`, {
        method: "DELETE",
      });
      return handleResponse<{ success: boolean }>(response);
    },
  },

  // ============================================================================
  // DEVICES INVENTORY (Company Stock)
  // ============================================================================

  devicesInventory: {
    getAll: async () => {
      const response = await fetch(`${API_BASE}/inventory`, fetchOptions());
      return handleResponse<any[]>(response);
    },
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/inventory`, fetchOptions({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }));
      return handleResponse<any>(response);
    },
    update: async (id: string, data: any) => {
      const response = await fetch(`${API_BASE}/inventory/${id}`, fetchOptions({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }));
      return handleResponse<any>(response);
    },
    delete: async (id: string) => {
      const response = await fetch(`${API_BASE}/inventory/${id}`, fetchOptions({
        method: "DELETE",
      }));
      return handleResponse<{ success: boolean }>(response);
    },
  },

  // ============================================================================
  // TICKETS
  // ============================================================================

  tickets: {
    getAll: async (tenantId: string) => {
      const response = await fetch(`${API_BASE}/tickets?tenantId=${tenantId}`);
      return handleResponse<any[]>(response);
    },
    
    getOne: async (id: string) => {
      const response = await fetch(`${API_BASE}/tickets/${id}`);
      return handleResponse<any>(response);
    },
    
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    update: async (id: string, data: any) => {
      const response = await fetch(`${API_BASE}/tickets/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    delete: async (id: string) => {
      const response = await fetch(`${API_BASE}/tickets/${id}`, {
        method: "DELETE",
      });
      return handleResponse<{ success: boolean }>(response);
    },
  },

  // ============================================================================
  // TICKET MESSAGES
  // ============================================================================

  ticketMessages: {
    getAll: async (ticketId: string) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/messages`);
      return handleResponse<any[]>(response);
    },
    
    create: async (ticketId: string, data: any) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
  },

  // ============================================================================
  // CSAT RATINGS
  // ============================================================================

  csat: {
    get: async (ticketId: string) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/csat`);
      return handleResponse<any>(response);
    },
    
    create: async (ticketId: string, data: any) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/csat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    getStats: async (tenantId?: string) => {
      const url = tenantId
        ? `${API_BASE}/csat/stats?tenantId=${tenantId}`
        : `${API_BASE}/csat/stats`;
      const response = await fetch(url);
      return handleResponse<any>(response);
    },
  },

  // ============================================================================
  // SPARE PARTS (tenant-scoped via session)
  // ============================================================================

  spareParts: {
    getAll: async () => {
      const response = await fetch(`${API_BASE}/spare-parts`, fetchOptions());
      return handleResponse<any[]>(response);
    },
    
    get: async (id: string) => {
      const response = await fetch(`${API_BASE}/spare-parts/${id}`, fetchOptions());
      return handleResponse<any>(response);
    },
    
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/spare-parts`, fetchOptions({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }));
      return handleResponse<any>(response);
    },
    
    update: async (id: string, data: any) => {
      const response = await fetch(`${API_BASE}/spare-parts/${id}`, fetchOptions({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }));
      return handleResponse<any>(response);
    },
    
    delete: async (id: string) => {
      const response = await fetch(`${API_BASE}/spare-parts/${id}`, fetchOptions({
        method: "DELETE",
      }));
      return handleResponse<{ success: boolean }>(response);
    },
    
    adjustStock: async (id: string, data: { type: 'IN' | 'OUT' | 'ADJUST', quantity: number, reason: string }) => {
      const response = await fetch(`${API_BASE}/spare-parts/${id}/adjust`, fetchOptions({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }));
      return handleResponse<{ success: boolean, sparePart: any }>(response);
    },
    
    getTransactions: async (id: string) => {
      const response = await fetch(`${API_BASE}/spare-parts/${id}/transactions`, fetchOptions());
      return handleResponse<any[]>(response);
    },
  },

  // ============================================================================
  // SLA RULES
  // ============================================================================

  slaRules: {
    getAll: async () => {
      const response = await fetch(`${API_BASE}/sla-rules`);
      return handleResponse<any[]>(response);
    },
    
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/sla-rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    update: async (id: string, data: any) => {
      const response = await fetch(`${API_BASE}/sla-rules/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
  },

  // ============================================================================
  // NOTIFICATIONS
  // ============================================================================

  notifications: {
    getAll: async (userId: string) => {
      const response = await fetch(`${API_BASE}/notifications?userId=${userId}`);
      return handleResponse<any[]>(response);
    },
    
    create: async (data: any) => {
      const response = await fetch(`${API_BASE}/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
    
    markAsRead: async (id: string) => {
      const response = await fetch(`${API_BASE}/notifications/${id}/read`, {
        method: "PATCH",
      });
      return handleResponse<any>(response);
    },
    
    markAllAsRead: async (userId: string) => {
      const response = await fetch(`${API_BASE}/notifications/mark-all-read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      return handleResponse<{ success: boolean }>(response);
    },
  },

  // ============================================================================
  // DASHBOARD STATS
  // ============================================================================

  dashboard: {
    getStats: async (tenantId?: string) => {
      const url = tenantId
        ? `${API_BASE}/dashboard/stats?tenantId=${tenantId}`
        : `${API_BASE}/dashboard/stats`;
      const response = await fetch(url);
      return handleResponse<any>(response);
    },
  },

  // ============================================================================
  // ENGINEER PORTAL
  // ============================================================================

  engineer: {
    getTickets: async (_userId: string) => {
      const response = await fetch(`${API_BASE}/engineer/tickets`, fetchOptions());
      return handleResponse<any[]>(response);
    },

    getTicket: async (_userId: string, ticketId: string) => {
      const response = await fetch(`${API_BASE}/engineer/tickets/${ticketId}`, fetchOptions());
      return handleResponse<any>(response);
    },

    addNote: async (_userId: string, ticketId: string, data: { content: string }) => {
      const response = await fetch(`${API_BASE}/engineer/tickets/${ticketId}/notes`, fetchOptions({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: data.content }),
      }));
      return handleResponse<any>(response);
    },

    updateTicketStatus: async (_userId: string, ticketId: string, status: string) => {
      const response = await fetch(`${API_BASE}/engineer/tickets/${ticketId}/status`, fetchOptions({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }));
      return handleResponse<any>(response);
    },

    getRatings: async (_userId: string, range?: number) => {
      const url = range 
        ? `${API_BASE}/engineer/ratings?range=${range}`
        : `${API_BASE}/engineer/ratings`;
      const response = await fetch(url, fetchOptions());
      return handleResponse<any>(response);
    },

    getPayroll: async (_userId: string) => {
      const response = await fetch(`${API_BASE}/engineer/payroll`, fetchOptions());
      return handleResponse<any[]>(response);
    },

    getPayrollById: async (_userId: string, payrollId: string) => {
      const response = await fetch(`${API_BASE}/engineer/payroll/${payrollId}`, fetchOptions());
      return handleResponse<any>(response);
    },

    getCompanies: async (_userId: string) => {
      const response = await fetch(`${API_BASE}/engineer/companies`, fetchOptions());
      return handleResponse<any[]>(response);
    },

    getDashboard: async (_userId: string) => {
      const response = await fetch(`${API_BASE}/engineer/dashboard`, fetchOptions());
      return handleResponse<any>(response);
    },
  },

  // ============================================================================
  // TICKET EVENTS (TIMELINE)
  // ============================================================================
  ticketEvents: {
    getByTicketId: async (ticketId: string) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/events`, fetchOptions());
      return handleResponse<any[]>(response);
    },
  },

  // ============================================================================
  // TICKET RATINGS
  // ============================================================================
  ticketRatings: {
    getByTicketId: async (ticketId: string) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/rating`, fetchOptions());
      return handleResponse<any>(response);
    },
    create: async (ticketId: string, data: { ratingOverall: number; comment?: string }) => {
      const response = await fetch(`${API_BASE}/tickets/${ticketId}/rating`, {
        ...fetchOptions(),
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return handleResponse<any>(response);
    },
  },
};
