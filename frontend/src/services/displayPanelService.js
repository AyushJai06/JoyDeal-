import api from './api';

export const displayPanelService = {
  async getActiveSlides() {
    const { data } = await api.get('/display-panel/slides');
    return Array.isArray(data.data) ? data.data : [];
  },
};
