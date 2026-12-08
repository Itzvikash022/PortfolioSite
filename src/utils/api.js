import dummyData from '../data/dummyData.json';

const API_BASE = '/api';
export const STATIC_DATA_STORAGE_KEY = 'useStaticDummyData';

export const isStaticDataEnabled = () => {
  try {
    return localStorage.getItem(STATIC_DATA_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

const getStaticResponse = (endpoint) => {
  if (endpoint === '/personal') return dummyData.personal;
  if (endpoint === '/projects') return dummyData.projects;
  if (endpoint === '/blogs') return dummyData.blogs;
  if (endpoint === '/certificates') return dummyData.certificates;
  if (endpoint === '/testimonials') return dummyData.testimonials;
  if (endpoint === '/timeline') return dummyData.timeline;
  if (endpoint.startsWith('/github-stats/')) return dummyData.githubStats;
  return null;
};

export const fetchAPI = async (endpoint, options = {}) => {
  const method = (options.method || 'GET').toUpperCase();
  const isAdminRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

  if (method === 'GET' && !isAdminRoute && isStaticDataEnabled()) {
    const staticPayload = getStaticResponse(endpoint);
    if (staticPayload !== null) {
      return staticPayload;
    }
  }

  const token = localStorage.getItem('adminToken') || 'admin123';

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = token;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Something went wrong');
  }

  return response.json();
};
