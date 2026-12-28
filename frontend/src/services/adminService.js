import api from './api';
import { displayPanelService } from './displayPanelService';
import { productService } from './productService';

export const adminService = {
  async getOverview() {
    const { data } = await api.get('/admin/overview');
    return data.data;
  },
  async getProducts(params = {}) {
    const { data } = await api.get('/admin/products', { params });
    return { items: data.data, pagination: data.pagination };
  },
  async getOrders(params = {}) {
    const { data } = await api.get('/admin/orders', { params });
    return { items: data.data, pagination: data.pagination };
  },
  async getOrder(id) {
    const { data } = await api.get(`/admin/orders/${id}`);
    return data.data;
  },
  async updateOrderStatus(id, orderStatus) {
    const { data } = await api.patch(`/admin/orders/${id}/status`, { orderStatus });
    return data.data;
  },
  async updateOrderPaymentStatus(id, payload) {
    const { data } = await api.patch(`/admin/orders/${id}/payment-status`, payload);
    return data.data;
  },
  async uploadProductImage(file, onUploadProgress) {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/admin/uploads/product-image', formData, {
      timeout: 45000,
      onUploadProgress,
    });
    return data.data;
  },
  async cleanupProductImages(publicIds = []) {
    if (!Array.isArray(publicIds) || publicIds.length === 0) return { requested: 0 };
    const { data } = await api.post('/admin/uploads/cleanup', { publicIds });
    return data.data;
  },
  async getDisplayPanelSlides() {
    const { data } = await api.get('/admin/display-panel/slides');
    return data.data;
  },
  async createDisplayPanelSlide(payload) {
    const { data } = await api.post('/admin/display-panel/slides', payload);
    displayPanelService.invalidateCache();
    return data.data;
  },
  async updateDisplayPanelSlide(id, payload) {
    const { data } = await api.put(`/admin/display-panel/slides/${id}`, payload);
    displayPanelService.invalidateCache();
    return { slide: data.data, cloudinaryCleanup: data.cloudinaryCleanup };
  },
  async setDisplayPanelSlideActive(id, isActive) {
    const { data } = await api.patch(`/admin/display-panel/slides/${id}/status`, { isActive });
    displayPanelService.invalidateCache();
    return data.data;
  },
  async reorderDisplayPanelSlides(slideIds) {
    const { data } = await api.put('/admin/display-panel/slides/order', { slideIds });
    displayPanelService.invalidateCache();
    return data.data;
  },
  async deleteDisplayPanelSlide(id) {
    const { data } = await api.delete(`/admin/display-panel/slides/${id}`);
    displayPanelService.invalidateCache();
    return data.cloudinaryCleanup;
  },
  async uploadDisplayPanelImage(file, onUploadProgress) {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/admin/uploads/display-panel-image', formData, {
      timeout: 45000,
      onUploadProgress,
    });
    return data.data;
  },
  async cleanupDisplayPanelUploads(publicIds = []) {
    if (!Array.isArray(publicIds) || publicIds.length === 0) return { requested: 0 };
    const { data } = await api.post('/admin/uploads/display-panel-cleanup', { publicIds });
    return data.data;
  },
  async getInventory(params = {}) {
    const { data } = await api.get('/admin/inventory', { params });
    return data;
  },
  async getInventoryHistory(params = {}) {
    const { data } = await api.get('/admin/inventory/history', { params });
    return data;
  },
  async getInventoryItem(id) {
    const { data } = await api.get(`/admin/inventory/${id}`);
    return data.data;
  },
  async adjustInventory(id, payload) {
    const { data } = await api.patch(`/admin/inventory/${id}/adjust`, payload);
    productService.invalidatePublicCache();
    return data;
  },
  async getCustomers(params = {}) {
    const { data } = await api.get('/admin/customers', { params });
    return data;
  },
  async getCustomer(id) {
    const { data } = await api.get(`/admin/customers/${id}`);
    return data.data;
  },
  async updateCustomerStatus(id, payload) {
    const { data } = await api.patch(`/admin/customers/${id}/status`, payload);
    return data;
  },
};
