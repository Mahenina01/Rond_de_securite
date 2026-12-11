import api from "../api/axios";
import endpoints from "../api/endpoints";

const departementsService = {
  getAll: async () => {
    const response = await api.get(endpoints.departements.list);
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(endpoints.departements.detail(id));
    return response.data;
  },

  create: async (data) => {
    const response = await api.post(endpoints.departements.create, data);
    return response.data;
  },

  update: async (id, data) => {
    const response = await api.put(endpoints.departements.update(id), data);
    return response.data;
  },

  updateStatus: async (id, isActive) => {
    const response = await api.patch(
      endpoints.departements.updateStatus(id),
      null,
      { params: { isActive } },
    );
    return response.data;
  },

  delete: async (id) => {
    const response = await api.delete(endpoints.departements.delete(id));
    return response.data;
  },

  addLocations: async (id, locationIds) => {
    const response = await api.post(endpoints.departements.addLocations(id), {
      locationIds,
    });
    return response.data;
  },

  removeLocation: async (id, locationId) => {
    const response = await api.delete(
      endpoints.departements.removeLocation(id, locationId),
    );
    return response.data;
  },
};

export default departementsService;
