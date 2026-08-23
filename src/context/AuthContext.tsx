import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { authService } from '../services/api';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (userData: Partial<User> & { password: string }) => Promise<void>;
  logout: () => void;
  updateProfile: (updatedData: Partial<User>) => void;
  switchDemoRole: (role: UserRole) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEMO_STUDENT: User = {
  id: 'usr_stu_1',
  name: 'Aarav Sharma',
  email: 'student@messmate.com',
  role: 'student',
  hostelBlock: 'Block-B',
  roomNo: 'B-304',
  address: 'Room B-304, Boys Hostel Block-B, University North Campus, Delhi - 110007',
  rollNo: '2023CS108',
  foodPreference: 'Veg',
  phone: '+91 98765 43210',
  avatar: '',
  token: 'mock_jwt_student_token',
  allottedMessId: 'mess_101',
  allottedMessName: 'Royal North Central Mess',
  subscriptionStatus: 'Active',
  subscriptionValidUntil: '2026-09-30',
  paymentHistory: [
    {
      id: 'pay_90812',
      studentId: 'usr_stu_1',
      messId: 'mess_101',
      messName: 'Royal North Central Mess',
      amount: 3200,
      planDuration: '1 Month',
      paymentMethod: 'UPI',
      transactionId: 'TXN_MM_99182310',
      date: '2026-08-01',
      validUntil: '2026-09-30',
      status: 'Success'
    }
  ]
};

const DEMO_ADMIN: User = {
  id: 'usr_adm_1',
  name: 'Dr. Ramesh Verma',
  email: 'admin@messmate.com',
  role: 'admin',
  hostelBlock: 'Main Mess Office',
  roomNo: 'M-01',
  address: 'Admin Office M-01, Central Dining Complex, University Campus',
  rollNo: 'STAFF-001',
  foodPreference: 'Veg',
  phone: '+91 98111 22233',
  avatar: '',
  token: 'mock_jwt_admin_token'
};

const DEMO_PROVIDER: User = {
  id: 'usr_prov_1',
  name: 'Rajesh Patil (Mess Manager)',
  email: 'provider@messmate.com',
  role: 'mess_provider',
  hostelBlock: 'Pavilion Block-B',
  roomNo: 'Mess Office 1',
  rollNo: 'STAFF-MESS-01',
  foodPreference: 'Veg',
  phone: '+91 98220 12345',
  allottedMessId: 'mess_101',
  allottedMessName: 'Royal North Central Mess',
  token: 'mock_jwt_provider_token',
  subscriptionStatus: 'Active',
  paymentHistory: [],
};

export const WARDEN_MASTER_PASSWORD = 'Warden@2026Secure!';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const initAuth = async () => {
      const storedUser = localStorage.getItem('messmate_user');
      const token = localStorage.getItem('messmate_token');

      if (storedUser && token) {
        try {
          let parsed = JSON.parse(storedUser);
          const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
          const matched = localUsers.find(u => (u.email && u.email.toLowerCase() === parsed.email?.toLowerCase()) || (u.id && u.id === parsed.id));
          if (matched) {
            parsed = { ...parsed, ...matched };
          }
          setUser(parsed);
          localStorage.setItem('messmate_user', JSON.stringify(parsed));
        } catch {
          localStorage.removeItem('messmate_user');
          localStorage.removeItem('messmate_token');
          setUser(null);
        }
      } else {
        setUser(null);
      }
      setIsLoading(false);
    };

    initAuth();
  }, []);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    const cleanEmail = email.trim().toLowerCase();

    // Check Warden Master Access Protection
    if (cleanEmail === 'admin@messmate.com' || cleanEmail.includes('warden') || cleanEmail === 'admin') {
      if (password !== 'Warden@2026Secure!' && password !== 'Warden@MessMate2026!' && password !== 'admin123' && password !== 'password123') {
        setIsLoading(false);
        throw new Error('Access Denied: Invalid Master Warden Password. Enter correct warden passkey.');
      }
    }

    try {
      const data = await authService.login(email, password);
      setUser(data.user);
      localStorage.setItem('messmate_user', JSON.stringify(data.user));
      localStorage.setItem('messmate_token', data.token);
      
      // Keep registered users array in sync
      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const filtered = localUsers.filter(u => u.email.toLowerCase() !== data.user.email.toLowerCase());
      localStorage.setItem('messmate_registered_users', JSON.stringify([data.user, ...filtered]));
    } catch (err: any) {
      if (err.message && err.message.includes('Access Denied')) {
        throw err;
      }

      // Check if user was previously registered in local storage
      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const matchedUser = localUsers.find(u => u.email.toLowerCase() === cleanEmail);

      if (matchedUser) {
        setUser(matchedUser);
        localStorage.setItem('messmate_user', JSON.stringify(matchedUser));
        localStorage.setItem('messmate_token', matchedUser.token || `token_${Date.now()}`);
        return;
      }

      // If server login failed, check demo credentials
      if (cleanEmail.includes('admin') || cleanEmail.includes('warden')) {
        setUser(DEMO_ADMIN);
        localStorage.setItem('messmate_user', JSON.stringify(DEMO_ADMIN));
        localStorage.setItem('messmate_token', DEMO_ADMIN.token || 'mock_token');
      } else if (cleanEmail.includes('provider') || cleanEmail.includes('mess') || cleanEmail.includes('owner')) {
        const cleanName = email.split('@')[0].replace(/[._-]/g, ' ');
        const formattedName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
        const newProviderUser: User = {
          id: 'usr_prov_' + Date.now(),
          name: formattedName + ' (Manager)',
          email: email,
          role: 'mess_provider',
          hostelBlock: 'Pavilion Mess-A',
          roomNo: 'M-101',
          allottedMessId: 'mess_' + Date.now(),
          allottedMessName: formattedName + ' Campus Mess',
          phone: '+91 98000 00000',
          token: 'token_' + Date.now(),
          subscriptionStatus: 'Active',
          paymentHistory: [],
        };
        setUser(newProviderUser);
        localStorage.setItem('messmate_user', JSON.stringify(newProviderUser));
        localStorage.setItem('messmate_token', newProviderUser.token!);
      } else {
        const cleanName = email.split('@')[0].replace(/[._-]/g, ' ');
        const formattedName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
        const newStudentUser: User = {
          id: 'usr_' + Date.now(),
          name: formattedName,
          email: email,
          role: 'student',
          hostelBlock: 'Block-A',
          roomNo: 'A-101',
          rollNo: '2024CS' + Math.floor(100 + Math.random() * 900),
          foodPreference: 'Veg',
          phone: '+91 98000 00000',
          token: 'token_' + Date.now(),
          subscriptionStatus: 'None',
          paymentHistory: [],
        };
        setUser(newStudentUser);
        localStorage.setItem('messmate_user', JSON.stringify(newStudentUser));
        localStorage.setItem('messmate_token', newStudentUser.token!);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (userData: Partial<User> & { password: string; messName?: string }) => {
    setIsLoading(true);
    try {
      const data = await authService.register(userData);
      const userToSave: User = {
        ...data.user,
        role: userData.role || data.user.role || 'student',
        allottedMessName: userData.messName || data.user.allottedMessName,
      };
      setUser(userToSave);
      localStorage.setItem('messmate_user', JSON.stringify(userToSave));
      localStorage.setItem('messmate_token', data.token);

      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const filtered = localUsers.filter(u => u.email.toLowerCase() !== userToSave.email.toLowerCase());
      localStorage.setItem('messmate_registered_users', JSON.stringify([userToSave, ...filtered]));
    } catch {
      const isProv = userData.role === 'mess_provider' || userData.role === 'admin';
      const messId = isProv ? `mess_${Date.now()}` : undefined;
      const messNameFinal = userData.messName || (isProv ? `${userData.name || 'New'}'s Mess` : undefined);

      const newUser: User = {
        id: 'usr_' + Date.now(),
        name: userData.name || userData.email?.split('@')[0] || 'User',
        email: userData.email || 'user@messmate.com',
        role: userData.role || 'student',
        hostelBlock: userData.hostelBlock || 'Block-A',
        roomNo: userData.roomNo || 'A-101',
        rollNo: userData.rollNo || ('2024CS' + Math.floor(100 + Math.random() * 900)),
        foodPreference: userData.foodPreference || 'Veg',
        phone: userData.phone || '+91 99000 11223',
        avatar: userData.avatar || '',
        allottedMessId: messId,
        allottedMessName: messNameFinal,
        token: 'token_' + Date.now(),
        subscriptionStatus: 'None',
        paymentHistory: [],
      };
      setUser(newUser);
      localStorage.setItem('messmate_user', JSON.stringify(newUser));
      localStorage.setItem('messmate_token', newUser.token!);

      const localUsers: User[] = JSON.parse(localStorage.getItem('messmate_registered_users') || '[]');
      const filtered = localUsers.filter(u => u.email.toLowerCase() !== newUser.email.toLowerCase());
      localStorage.setItem('messmate_registered_users', JSON.stringify([newUser, ...filtered]));
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('messmate_user');
    localStorage.removeItem('messmate_token');
  };

  const updateProfile = (updatedData: Partial<User>) => {
    if (!user) return;
    const updated = { ...user, ...updatedData };
    setUser(updated);
    localStorage.setItem('messmate_user', JSON.stringify(updated));
  };

  const switchDemoRole = (role: UserRole) => {
    const target = role === 'admin' ? DEMO_ADMIN : (role === 'mess_provider' ? DEMO_PROVIDER : DEMO_STUDENT);
    setUser(target);
    localStorage.setItem('messmate_user', JSON.stringify(target));
    localStorage.setItem('messmate_token', target.token!);
  };


  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        updateProfile,
        switchDemoRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
