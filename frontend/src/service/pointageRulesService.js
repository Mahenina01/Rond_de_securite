import api from "../api/axios";
import endpoints from "../api/endpoints";

const pointageRulesService = {
  getAll: async () => {
    const response = await api.get(endpoints.pointageRules.list);
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(endpoints.pointageRules.detail(id));
    return response.data;
  },

  create: async (data) => {
    const response = await api.post(endpoints.pointageRules.create, data);
    return response.data;
  },

  update: async (id, data) => {
    const response = await api.put(endpoints.pointageRules.update(id), data);
    return response.data;
  },

  updateStatus: async (id, active) => {
    const response = await api.patch(
      endpoints.pointageRules.updateStatus(id),
      null,
      { params: { active } },
    );
    return response.data;
  },

  delete: async (id) => {
    await api.delete(endpoints.pointageRules.delete(id));
  },
};

export default pointageRulesService;
