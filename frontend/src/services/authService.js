import api from './api';

export async function registerRequest({ name, email, password, role }) {
  const { data } = await api.post('/auth/register', { name, email, password, role });
  return data; // { accessToken, user }
}

export async function loginRequest({ email, password }) {
  const { data } = await api.post('/auth/login', { email, password });
  return data; // { accessToken, user }
}

export async function fetchCurrentUser() {
  const { data } = await api.get('/auth/me');
  return data; // { id, name, email, role, createdAt }
}

export async function fetchOAuthProviders() {
  const { data } = await api.get('/auth/oauth/providers');
  return data; // { google: boolean, github: boolean }
}

export async function fetchHealth() {
  const { data } = await api.get('/health');
  return data; // { status, service, timestamp }
}
