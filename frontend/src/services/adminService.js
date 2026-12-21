import api from './api';

/** Admin-only user management + activity log (Part 2 roles contract). */

export async function fetchUsers() {
  const { data } = await api.get('/users');
  return Array.isArray(data) ? data : data?.users || []; // [{ id, name, email, role, createdAt }]
}

export async function updateUserRole(userId, role) {
  const { data } = await api.patch(`/users/${userId}/role`, { role });
  return data; // updated user (or envelope containing it)
}

export async function fetchAdminStatus() {
  const { data } = await api.get('/users/admin-status');
  return data; // { hasAdmin, myRole }
}

export async function claimAdmin() {
  const { data } = await api.post('/users/me/claim-admin');
  return data; // updated user (or envelope containing it)
}

export async function fetchActivity(limit = 100) {
  const { data } = await api.get('/activity', { params: { limit } });
  return Array.isArray(data) ? data : data?.activity || data?.items || [];
  // [{ id, userId, userEmail, action, detail, createdAt }]
}
