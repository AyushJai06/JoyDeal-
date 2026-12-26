import api from './api';

export const userService = {
  async getProfile() {
    const { data } = await api.get('/users/profile');
    return data.data.user;
  },
  async updateProfile(payload) {
    const { data } = await api.patch('/users/profile', payload);
    return data.data.user;
  },
  async getAddresses() {
    const { data } = await api.get('/users/addresses');
    return data.data;
  },
  async createAddress(payload) {
    const { data } = await api.post('/users/addresses', payload);
    return data.data;
  },
  async updateAddress(id, payload) {
    const { data } = await api.put(`/users/addresses/${id}`, payload);
    return data.data;
  },
  async deleteAddress(id) {
    const { data } = await api.delete(`/users/addresses/${id}`);
    return data.data;
  },
};
