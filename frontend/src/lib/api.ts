const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface FetchOptions extends RequestInit {
  data?: any;
}

async function fetchApi(endpoint: string, options: FetchOptions = {}) {
  const { data, ...fetchOptions } = options;

  const config: RequestInit = {
    ...fetchOptions,
    headers: {
      'Content-Type': 'application/json',
      ...fetchOptions.headers,
    },
    credentials: 'include', 
  };

  if (data) {
    config.body = JSON.stringify(data);
  }

  try {
    const response = await fetch(`${API_URL}${endpoint}`, config);

    // Handle different error status codes
    if (!response.ok) {
      let errorMessage = 'An error occurred';
      
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorData.error || errorMessage;
        
        // Make error messages more user-friendly
        if (response.status === 409) {
          errorMessage = 'An account with this email already exists';
        } else if (response.status === 401) {
          errorMessage = 'Invalid credentials or session expired';
        } else if (response.status === 400) {
          errorMessage = errorData.message || 'Please check your input';
        }
      } catch (e) {
        // If JSON parsing fails, use generic message
        if (response.status === 409) {
          errorMessage = 'An account with this email already exists';
        } else if (response.status === 401) {
          errorMessage = 'Invalid credentials or session expired';
        }
      }
      
      throw new Error(errorMessage);
    }

    return response.json();
  } catch (error: any) {
    // Handle network errors
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('Cannot connect to server. Please check if the backend is running.');
    }
    throw error;
  }
}

export const api = {
  signUp: (email: string, password: string, name: string) =>
    fetchApi('/auth/signup', {
      method: 'POST',
      data: { email, password, name },
    }),

  signIn: (email: string, password: string) =>
    fetchApi('/auth/signin', {
      method: 'POST',
      data: { email, password },
    }),

  signOut: () =>
    fetchApi('/auth/signout', {
      method: 'POST',
    }),

  refresh: () =>
    fetchApi('/auth/refresh', {
      method: 'POST',
    }),

  getMe: () => fetchApi('/auth/me'),
};