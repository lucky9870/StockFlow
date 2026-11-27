import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Building2, Bell, User, Shield, Save, Sun, Moon } from 'lucide-react';
import { authApi, settingsApi, usersApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound' },
];

const TIMEZONES = ['Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York'];

export function SettingsPage() {
  const { user, isAdmin, updateLocalUser } = useAuth();
  const { settings, setSettings } = useSettings();
  const { theme, setTheme } = useTheme();

  // Business form state
  const [bizForm, setBizForm] = useState({
    businessName: settings.businessName || '',
    businessLogo: settings.businessLogo || '',
    currency: settings.currency || 'INR',
    currencySymbol: settings.currencySymbol || '₹',
    timezone: settings.timezone || 'Asia/Kolkata',
    defaultLowStockThreshold: settings.defaultLowStockThreshold ?? 10,
    notificationPreferences: settings.notificationPreferences || {
      lowStockAlerts: true,
      outOfStockAlerts: true,
      poReminders: true,
      adjustmentAlerts: true,
    },
  });
  const [savingBiz, setSavingBiz] = useState(false);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form state
  const [passForm, setPassForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPass, setSavingPass] = useState(false);

  // Team list (Admin only)
  const [teamUsers, setTeamUsers] = useState([]);

  useEffect(() => {
    setBizForm({
      businessName: settings.businessName || '',
      businessLogo: settings.businessLogo || '',
      currency: settings.currency || 'INR',
      currencySymbol: settings.currencySymbol || '₹',
      timezone: settings.timezone || 'Asia/Kolkata',
      defaultLowStockThreshold: settings.defaultLowStockThreshold ?? 10,
      notificationPreferences: settings.notificationPreferences || {
        lowStockAlerts: true,
        outOfStockAlerts: true,
        poReminders: true,
        adjustmentAlerts: true,
      },
    });
  }, [settings]);

  useEffect(() => {
    if (isAdmin) {
      usersApi
        .list()
        .then((res) => setTeamUsers(res.data || []))
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleSaveBusiness = async (e) => {
    e.preventDefault();
    setSavingBiz(true);
    try {
      const res = await settingsApi.update(bizForm);
      setSettings(res.data);
      toast.success('Workspace settings saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingBiz(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await authApi.updateProfile(profileForm);
      updateLocalUser(res.data);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passForm.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (passForm.newPassword !== passForm.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingPass(true);
    try {
      await authApi.changePassword({
        currentPassword: passForm.currentPassword,
        newPassword: passForm.newPassword,
      });
      setPassForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPass(false);
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    try {
      const res = await usersApi.update(userId, { role: nextRole });
      setTeamUsers((prev) => prev.map((u) => (u._id === userId ? res.data : u)));
      toast.success('User role updated.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Appearance</h3>
            <p className="text-xs text-slate-500">Switch between Light and Dark theme for your workspace.</p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5 text-indigo-400" />
              Dark
            </button>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="business">
        <TabsList>
          <TabsTrigger value="business">
            <Building2 className="mr-1.5 h-3.5 w-3.5" />
            Business & Alerts
          </TabsTrigger>
          <TabsTrigger value="profile">
            <User className="mr-1.5 h-3.5 w-3.5" />
            Profile & Password
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="team">
              <Shield className="mr-1.5 h-3.5 w-3.5" />
              Team & Roles
            </TabsTrigger>
          )}
        </TabsList>

        {/* Business & Notifications */}
        <TabsContent value="business">
          <form onSubmit={handleSaveBusiness} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Business Profile</CardTitle>
                <CardDescription>
                  Configure your store identity, currency, and inventory defaults.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="biz-name">Business Name</Label>
                  <Input
                    id="biz-name"
                    disabled={!isAdmin}
                    value={bizForm.businessName}
                    onChange={(e) => setBizForm((s) => ({ ...s, businessName: e.target.value }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="biz-logo">Business Logo URL (Optional)</Label>
                  <Input
                    id="biz-logo"
                    disabled={!isAdmin}
                    placeholder="https://example.com/logo.png"
                    value={bizForm.businessLogo}
                    onChange={(e) => setBizForm((s) => ({ ...s, businessLogo: e.target.value }))}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Currency</Label>
                    <Select
                      disabled={!isAdmin}
                      value={bizForm.currency}
                      onValueChange={(code) => {
                        const found = CURRENCIES.find((c) => c.code === code);
                        setBizForm((s) => ({
                          ...s,
                          currency: code,
                          currencySymbol: found?.symbol || '₹',
                        }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CURRENCIES.map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Time Zone</Label>
                    <Select
                      disabled={!isAdmin}
                      value={bizForm.timezone}
                      onValueChange={(tz) => setBizForm((s) => ({ ...s, timezone: tz }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIMEZONES.map((tz) => (
                          <SelectItem key={tz} value={tz}>
                            {tz}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="def-thresh">Default Low-Stock Threshold</Label>
                  <Input
                    id="def-thresh"
                    type="number"
                    min="0"
                    disabled={!isAdmin}
                    value={bizForm.defaultLowStockThreshold}
                    onChange={(e) =>
                      setBizForm((s) => ({ ...s, defaultLowStockThreshold: Number(e.target.value) }))
                    }
                  />
                </div>

                {!isAdmin && (
                  <p className="text-xs text-amber-600">
                    Only Admins can modify workspace-wide business settings.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-slate-500" />
                  <CardTitle>Notification Preferences</CardTitle>
                </div>
                <CardDescription>Choose which automated inventory alerts are generated.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  {
                    key: 'lowStockAlerts',
                    label: 'Low-Stock Alerts',
                    desc: 'Notify when product stock drops at or below minimum threshold',
                  },
                  {
                    key: 'outOfStockAlerts',
                    label: 'Out-of-Stock Alerts',
                    desc: 'Critical alert when product inventory reaches 0 units',
                  },
                  {
                    key: 'poReminders',
                    label: 'Purchase Order Reminders',
                    desc: 'Notify when new purchase orders are pending or ordered',
                  },
                  {
                    key: 'adjustmentAlerts',
                    label: 'Stock Adjustment Logs',
                    desc: 'Create an alert entry whenever manual stock audits occur',
                  },
                ].map((pref) => (
                  <div key={pref.key} className="flex items-center justify-between gap-4 rounded-md border border-slate-100 p-3">
                    <div>
                      <div className="text-xs font-medium text-slate-900">{pref.label}</div>
                      <div className="text-[11px] text-slate-500">{pref.desc}</div>
                    </div>
                    <Switch
                      disabled={!isAdmin}
                      checked={Boolean(bizForm.notificationPreferences?.[pref.key])}
                      onCheckedChange={(checked) =>
                        setBizForm((s) => ({
                          ...s,
                          notificationPreferences: {
                            ...s.notificationPreferences,
                            [pref.key]: checked,
                          },
                        }))
                      }
                    />
                  </div>
                ))}

                {isAdmin && (
                  <div className="pt-2">
                    <Button type="submit" variant="primary" disabled={savingBiz}>
                      <Save className="h-3.5 w-3.5" />
                      {savingBiz ? 'Saving...' : 'Save Business Settings'}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        {/* Profile & Password */}
        <TabsContent value="profile">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Profile Information</CardTitle>
                <CardDescription>Update your personal contact details.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Email Address</Label>
                    <Input value={user?.email || ''} disabled />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Role</Label>
                    <div>
                      <Badge variant="info">{user?.role}</Badge>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-name">Full Name</Label>
                    <Input
                      id="prof-name"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-phone">Phone Number</Label>
                    <Input
                      id="prof-phone"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </div>
                  <Button type="submit" variant="primary" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Update Profile'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Change Password</CardTitle>
                <CardDescription>Ensure your account uses a strong password.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="cur-pass">Current Password</Label>
                    <Input
                      id="cur-pass"
                      type="password"
                      value={passForm.currentPassword}
                      onChange={(e) => setPassForm((p) => ({ ...p, currentPassword: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-pass">New Password</Label>
                    <Input
                      id="new-pass"
                      type="password"
                      value={passForm.newPassword}
                      onChange={(e) => setPassForm((p) => ({ ...p, newPassword: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cnf-pass">Confirm New Password</Label>
                    <Input
                      id="cnf-pass"
                      type="password"
                      value={passForm.confirmPassword}
                      onChange={(e) => setPassForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    />
                  </div>
                  <Button type="submit" variant="outline" disabled={savingPass}>
                    {savingPass ? 'Updating...' : 'Update Password'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Team & Roles */}
        {isAdmin && (
          <TabsContent value="team">
            <Card>
              <CardHeader>
                <CardTitle>Team & Role-Based Access Control</CardTitle>
                <CardDescription>
                  Manage access levels: Admin (full), Manager (catalog & POs), Staff (inventory view & movements).
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Role</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teamUsers.map((u) => (
                      <TableRow key={u._id}>
                        <TableCell className="font-medium text-slate-900">{u.name}</TableCell>
                        <TableCell className="text-xs text-slate-600">{u.email}</TableCell>
                        <TableCell className="text-xs text-slate-500">{u.phone || '—'}</TableCell>
                        <TableCell>
                          <Select
                            disabled={u._id === user?._id}
                            value={u.role}
                            onValueChange={(r) => handleRoleChange(u._id, r)}
                          >
                            <SelectTrigger className="h-8 w-32 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Admin">Admin</SelectItem>
                              <SelectItem value="Manager">Manager</SelectItem>
                              <SelectItem value="Staff">Staff</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
