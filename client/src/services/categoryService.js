import api from './api';

export const categoryService = {
  getAll: async (params = {}) => {
    const response = await api.get('/categories', { params });
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(`/categories/${id}`);
    return response.data;
  },

  create: async (categoryData) => {
    const response = await api.post('/categories', categoryData);
    return response.data;
  },

  update: async (id, categoryData) => {
    const response = await api.put(`/categories/${id}`, categoryData);
    return response.data;
  },

  archive: async (id) => (await api.patch(`/categories/${id}/archive`)).data,

  restore: async (id) => (await api.patch(`/categories/${id}/restore`)).data,

  delete: async (id) => {
    const response = await api.delete(`/categories/${id}`);
    return response.data;
  },
};
