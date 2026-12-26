import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { homePathFor, normalizeRole } from '../utils/role.util';

interface ProtectedRouteProps {
  allowedRoles?: string[];
  children?: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const userStr = localStorage.getItem('user');
  
  if (!userStr) {
    return <Navigate to="/login" replace />;
  }

  try {
    const user = JSON.parse(userStr);
    
    // Check role if allowedRoles is provided
    if (allowedRoles && allowedRoles.length > 0) {
      if (!allowedRoles.includes(normalizeRole(user.role) ?? '')) {
        // Redirect to their respective home page based on role
        return <Navigate to={homePathFor(user.role)} replace />;
      }
    }

    return children ? <>{children}</> : <Outlet />;
  } catch (error) {
    // If parsing fails or something goes wrong, force re-login
    localStorage.removeItem('user');
    return <Navigate to="/login" replace />;
  }
};

export default ProtectedRoute;
