import api from './api';

export const adminService = {
  async getOverview() {
    const { data } = await api.get('/admin/overview');
    return data.data;
  },
};
