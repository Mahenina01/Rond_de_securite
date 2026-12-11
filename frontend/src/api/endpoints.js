const endpoints = {
  auth: {
    login: "/users/login",
    logout: "/users/logout",
    me: "/users/me",
    profile: "/users/me",
    photo: "/users/me/photo",
    password: "/users/me/password",
  },

  agents: {
    list: "/agents",
    create: "/agents",
    detail: (id) => `/agents/${id}`,
    update: (id) => `/agents/${id}`,
    updateStatus: (id) => `/agents/${id}/status`,
    delete: (id) => `/agents/${id}`,
  },

  logs: {
    list: "/logs",
    detail: (id) => `/logs/${id}`,
    delete: (id) => `/logs/${id}`,
  },

  alerts: {
    list: "/alerts",
    summary: "/alerts/summary",
    detail: (id) => `/alerts/${id}`,
    history: (id) => `/alerts/${id}/history`,
    acknowledge: (id) => `/alerts/${id}/acknowledge`,
    resolve: (id) => `/alerts/${id}/resolve`,
    delete: (id) => `/alerts/${id}`,
  },

  pointageRules: {
    list: "/pointage-rules",
    detail: (id) => `/pointage-rules/${id}`,
    create: "/pointage-rules",
    update: (id) => `/pointage-rules/${id}`,
    updateStatus: (id) => `/pointage-rules/${id}/status`,
    delete: (id) => `/pointage-rules/${id}`,
  },

  dashboard: {
    stats: "/dashboard/stats",
    weeklyPassages: "/dashboard/weekly-passages",
  },

  notifications: {
    list: "/notifications",
    detail: (id) => `/notifications/${id}`,
    read: (id) => `/notifications/${id}/read`,
    archive: (id) => `/notifications/${id}/archive`,
  },

  locations: {
    list: "/locations",
    search: "/locations",
    detail: (id) => `/locations/${id}`,
    deviceId: (deviceId) => `/locations/by-device/${deviceId}`,
    create: "/locations",
    update: (id) => `/locations/${id}`,
    updateStatus: (id) => `/locations/${id}/status`,
    delete: (id) => `/locations/${id}`,
  },

  departements: {
    list: "/departements",
    detail: (id) => `/departements/${id}`,
    create: "/departements",
    update: (id) => `/departements/${id}`,
    updateStatus: (id) => `/departements/${id}/status`,
    delete: (id) => `/departements/${id}`,
    addLocations: (id) => `/departements/${id}/locations`,
    removeLocation: (id, locationId) =>
      `/departements/${id}/locations/${locationId}`,
  },

  devices: {
    list: "/devices",
    create: "/devices",
    detail: (id) => `/devices/${id}`,
    update: (id) => `/devices/update/${id}`,
    updateStatus: (id) => `/devices/update/status/${id}`,
    delete: (id) => `/devices/${id}`,
  },
};

export default endpoints;
