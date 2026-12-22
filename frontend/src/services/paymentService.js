import api from './api';

export const paymentService = {
  async getMethods() {
    const { data } = await api.get('/payments/methods');
    return data.data;
  },
};
