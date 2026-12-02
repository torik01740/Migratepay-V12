import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Heading,
    Text,
    Button,
    Badge,
    Grid,
    Input,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { userProfileApi, mfaApi } from '../../../services/dashboardApi';
import { toaster } from '../../../components/feedback/toaster';
import {
    LockIcon,
    MailIcon,
    PhoneIcon,
    KeyIcon,
    ShieldCheckIcon,
    CheckIcon,
    AlertTriangleIcon,
    formatShortDate,
} from './profile/profileHelpers';

export const SecurityModule = ({ onNavigate }) => {
    const { user, refreshUser } = useAuth();
    const [overview, setOverview] = useState(null);

    // Password change state
    const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '', new_password_confirmation: '' });
    const [pwdSaving, setPwdSaving] = useState(false);

    // Email change state
    const [emailForm, setEmailForm] = useState({ new_email: '', current_password: '' });
    const [emailCode, setEmailCode] = useState('');
    const [emailDevCode, setEmailDevCode] = useState('');
    const [emailBusy, setEmailBusy] = useState(false);

    // Phone change state
    const [phoneForm, setPhoneForm] = useState({ new_phone: '', current_password: '' });
    const [phoneCode, setPhoneCode] = useState('');
    const [phoneDevCode, setPhoneDevCode] = useState('');
    const [phoneBusy, setPhoneBusy] = useState(false);

    // TOTP MFA state
    const [mfaEnabled, setMfaEnabled] = useState(false);
    const [mfaStep, setMfaStep] = useState('idle'); // 'idle' | 'setup' | 'recovery' | 'disable' | 'regenerate'
    const [mfaSetupData, setMfaSetupData] = useState(null);
    const [mfaOtp, setMfaOtp] = useState('');
    const [mfaPassword, setMfaPassword] = useState('');
    const [recoveryCodes, setRecoveryCodes] = useState([]);
    const [mfaBusy, setMfaBusy] = useState(false);

    const loadSecurityState = useCallback(async () => {
        try {
            const [ovRes, mfaRes] = await Promise.all([
                userProfileApi.getSecurityOverview().catch(() => null),
                mfaApi.getStatus().catch(() => null),
            ]);
            if (ovRes?.success) {
                setOverview(ovRes.security);
            }
            if (mfaRes) {
                setMfaEnabled(Boolean(mfaRes.enabled ?? mfaRes.mfa_enabled));
            }
        } catch (err) {
            console.error('Failed to load security overview:', err);
        }
    }, []);

    useEffect(() => {
        loadSecurityState();
    }, [loadSecurityState]);

    const handleChangePassword = async (e) => {
        e.preventDefault();
        if (pwdForm.new_password.length < 8) {
            toaster.create({ title: 'Weak Password', description: 'New password must be at least 8 characters.', type: 'warning' });
            return;
        }
        if (pwdForm.new_password !== pwdForm.new_password_confirmation) {
            toaster.create({ title: 'Mismatch', description: 'New password and confirmation do not match.', type: 'error' });
            return;
        }
        setPwdSaving(true);
        try {
            const res = await userProfileApi.changePassword({
                current_password: pwdForm.current_password,
                password: pwdForm.new_password,
                password_confirmation: pwdForm.new_password_confirmation,
            });
            if (res.success) {
                toaster.create({ title: 'Password Updated', description: res.message, type: 'success' });
                setPwdForm({ current_password: '', new_password: '', new_password_confirmation: '' });
                loadSecurityState();
            }
        } catch (err) {
            toaster.create({ title: 'Password Update Failed', description: err?.message || 'Unable to change password.', type: 'error' });
        } finally {
            setPwdSaving(false);
        }
    };

    // Email Change Workflow
    const handleEmailChangeRequest = async (e) => {
        e.preventDefault();
        setEmailBusy(true);
        try {
            const res = await userProfileApi.requestEmailChange(emailForm);
            if (res.success) {
                toaster.create({ title: 'Verification Code Issued', description: res.message, type: 'success' });
                setEmailDevCode(res.dev_code || '');
                setEmailForm({ new_email: '', current_password: '' });
                await refreshUser?.();
                await loadSecurityState();
            }
        } catch (err) {
            toaster.create({ title: 'Email Change Failed', description: err?.message || 'Unable to initiate email update.', type: 'error' });
        } finally {
            setEmailBusy(false);
        }
    };

    const handleVerifyEmailChange = async (e) => {
        e.preventDefault();
        setEmailBusy(true);
        try {
            const res = await userProfileApi.verifyEmailChange(emailCode.trim());
            if (res.success) {
                toaster.create({ title: 'Email Updated', description: res.message, type: 'success' });
                setEmailCode('');
                setEmailDevCode('');
                await refreshUser?.();
                await loadSecurityState();
            }
        } catch (err) {
            toaster.create({ title: 'Verification Failed', description: err?.message || 'Invalid or expired verification code.', type: 'error' });
        } finally {
            setEmailBusy(false);
        }
    };

    const handleCancelEmailChange = async () => {
        setEmailBusy(true);
        try {
            await userProfileApi.cancelEmailChange();
            setEmailCode('');
            setEmailDevCode('');
            await refreshUser?.();
            await loadSecurityState();
            toaster.create({ title: 'Cancelled', description: 'Pending email change cancelled.', type: 'info' });
        } finally {
            setEmailBusy(false);
        }
    };

    // Phone Change Workflow
    const handlePhoneChangeRequest = async (e) => {
        e.preventDefault();
        setPhoneBusy(true);
        try {
            const res = await userProfileApi.requestPhoneChange(phoneForm);
            if (res.success) {
                toaster.create({ title: 'Verification Code Issued', description: res.message, type: 'success' });
                setPhoneDevCode(res.dev_code || '');
                setPhoneForm({ new_phone: '', current_password: '' });
                await refreshUser?.();
                await loadSecurityState();
            }
        } catch (err) {
            toaster.create({ title: 'Phone Update Failed', description: err?.message || 'Unable to initiate phone update.', type: 'error' });
        } finally {
            setPhoneBusy(false);
        }
    };

    const handleVerifyPhoneChange = async (e) => {
        e.preventDefault();
        setPhoneBusy(true);
        try {
            const res = await userProfileApi.verifyPhoneChange(phoneCode.trim());
            if (res.success) {
                toaster.create({ title: 'Phone Verified', description: res.message, type: 'success' });
                setPhoneCode('');
                setPhoneDevCode('');
                await refreshUser?.();
                await loadSecurityState();
            }
        } catch (err) {
            toaster.create({ title: 'Verification Failed', description: err?.message || 'Invalid or expired code.', type: 'error' });
        } finally {
            setPhoneBusy(false);
        }
    };

    const handleCancelPhoneChange = async () => {
        setPhoneBusy(true);
        try {
            await userProfileApi.cancelPhoneChange();
            setPhoneCode('');
            setPhoneDevCode('');
            await refreshUser?.();
            await loadSecurityState();
            toaster.create({ title: 'Cancelled', description: 'Pending phone verification cancelled.', type: 'info' });
        } finally {
            setPhoneBusy(false);
        }
    };

    // TOTP Two-Factor Handlers
    const handleStartMfaSetup = async () => {
        setMfaBusy(true);
        try {
            const res = await mfaApi.setup();
            if (res.success) {
                setMfaSetupData(res);
                setMfaOtp('');
                setMfaStep('setup');
            }
        } catch (err) {
            toaster.create({ title: '2FA Setup Error', description: err?.message || 'Unable to start authenticator setup.', type: 'error' });
        } finally {
            setMfaBusy(false);
        }
    };

    const handleConfirmMfa = async (e) => {
        e.preventDefault();
        setMfaBusy(true);
        try {
            const res = await mfaApi.confirm(mfaOtp.trim());
            if (res.success) {
                setMfaEnabled(true);
                setRecoveryCodes(res.recovery_codes || []);
                setMfaStep('recovery');
                setMfaOtp('');
                await refreshUser?.();
                await loadSecurityState();
                toaster.create({ title: '2FA Enabled', description: res.message || 'Two-factor authentication is now active.', type: 'success' });
            }
        } catch (err) {
            toaster.create({ title: 'Invalid Authenticator Code', description: err?.message || 'Verify the 6-digit code from your app.', type: 'error' });
        } finally {
            setMfaBusy(false);
        }
    };

    const handleRegenerateCodes = async (e) => {
        e.preventDefault();
        setMfaBusy(true);
        try {
            const res = await mfaApi.regenerateRecoveryCodes({ password: mfaPassword, code: mfaOtp.trim() });
            if (res.success) {
                setRecoveryCodes(res.recovery_codes || []);
                setMfaStep('recovery');
                setMfaPassword('');
                setMfaOtp('');
                toaster.create({ title: 'Recovery Codes Regenerated', description: 'Save these new backup codes securely.', type: 'success' });
            }
        } catch (err) {
            toaster.create({ title: 'Verification Failed', description: err?.message || 'Check your password and authenticator code.', type: 'error' });
        } finally {
            setMfaBusy(false);
        }
    };

    const handleDisableMfa = async (e) => {
        e.preventDefault();
        setMfaBusy(true);
        try {
            const res = await mfaApi.disable({ password: mfaPassword, code: mfaOtp.trim() });
            if (res.success) {
                setMfaEnabled(false);
                setMfaStep('idle');
                setMfaPassword('');
                setMfaOtp('');
                await refreshUser?.();
                await loadSecurityState();
                toaster.create({ title: '2FA Disabled', description: res.message, type: 'warning' });
            }
        } catch (err) {
            toaster.create({ title: 'Disable Failed', description: err?.message || 'Invalid password or 2FA code.', type: 'error' });
        } finally {
            setMfaBusy(false);
        }
    };

    const pendingEmail = overview?.pending_email || user?.pending_email;
    const pendingPhone = overview?.pending_phone || user?.pending_phone;

    return (
        <VStack align="stretch" gap={6} maxW="100%" overflowX="hidden">
            {/* Hero Banner */}
            <Box
                bg="linear-gradient(135deg, #0A1128 0%, #16306B 60%, #1769FF 100%)"
                color="white"
                borderRadius="2xl"
                p={{ base: 5, md: 7 }}
                boxShadow="0 10px 28px rgba(10, 17, 40, 0.16)"
            >
                <Flex justify="space-between" align={{ base: 'flex-start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={4}>
                    <Box>
                        <HStack gap={2.5} mb={1}>
                            <LockIcon size={22} color="#34D399" />
                            <Heading fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800">
                                Security Settings
                            </Heading>
                        </HStack>
                        <Text fontSize="sm" color="whiteAlpha.800">
                            Protect your MigratePay account credentials, verified contact channels, and two-factor authentication.
                        </Text>
                    </Box>

                    <HStack gap={2} flexWrap="wrap">
                        <Badge bg={mfaEnabled ? '#10B981' : 'whiteAlpha.200'} color="white" px={3} py={1} borderRadius="full" fontSize="xs" fontWeight="700">
                            2FA: {mfaEnabled ? 'Active' : 'Disabled'}
                        </Badge>
                        <Badge bg={overview?.email_verified ? '#10B981' : '#F59E0B'} color="white" px={3} py={1} borderRadius="full" fontSize="xs" fontWeight="700">
                            Email: {overview?.email_verified ? 'Verified' : 'Unverified'}
                        </Badge>
                        <Badge bg={overview?.phone_verified ? '#10B981' : 'whiteAlpha.200'} color="white" px={3} py={1} borderRadius="full" fontSize="xs" fontWeight="700">
                            Phone: {overview?.phone_verified ? 'Verified' : 'Pending Verification'}
                        </Badge>
                    </HStack>
                </Flex>
            </Box>

            <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr' }} gap={6} alignItems="start">
                {/* 1. Change Password Card */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6} boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)">
                    <HStack gap={2.5} mb={1}>
                        <KeyIcon size={20} color="#1769FF" />
                        <Heading fontSize="md" fontWeight="800" color="#0A1128">Change Password</Heading>
                    </HStack>
                    <Text fontSize="xs" color="gray.500" mb={4}>
                        Use at least 8 characters combining uppercase, numbers, and symbols.
                    </Text>

                    <form onSubmit={handleChangePassword}>
                        <VStack align="stretch" gap={3.5}>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Current Password</Text>
                                <Input
                                    type="password"
                                    size="sm"
                                    borderRadius="xl"
                                    value={pwdForm.current_password}
                                    onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                                    required
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>New Password</Text>
                                <Input
                                    type="password"
                                    size="sm"
                                    borderRadius="xl"
                                    value={pwdForm.new_password}
                                    onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                                    minLength={8}
                                    required
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Confirm New Password</Text>
                                <Input
                                    type="password"
                                    size="sm"
                                    borderRadius="xl"
                                    value={pwdForm.new_password_confirmation}
                                    onChange={(e) => setPwdForm({ ...pwdForm, new_password_confirmation: e.target.value })}
                                    required
                                />
                            </Box>
                            <Button
                                type="submit"
                                size="sm"
                                bg="#0A1128"
                                color="white"
                                _hover={{ bg: '#1769FF' }}
                                borderRadius="xl"
                                loading={pwdSaving}
                                fontWeight="700"
                            >
                                Update Password
                            </Button>
                        </VStack>
                    </form>
                </Box>

                {/* 2. Two-Factor Authentication (TOTP) Card */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6} boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)">
                    <Flex justify="space-between" align="flex-start" gap={2} mb={2}>
                        <HStack gap={2.5}>
                            <ShieldCheckIcon size={20} color={mfaEnabled ? '#10B981' : '#64748B'} />
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">
                                Two-Factor Authentication (2FA)
                            </Heading>
                        </HStack>
                        <Badge colorPalette={mfaEnabled ? 'green' : 'gray'} borderRadius="full" px={2.5} py={0.5} fontSize="2xs">
                            {mfaEnabled ? 'Enabled' : 'Disabled'}
                        </Badge>
                    </Flex>
                    <Text fontSize="xs" color="gray.500" mb={4}>
                        Protect login and sensitive actions using Google Authenticator, Authy, or 1Password TOTP codes.
                    </Text>

                    {!mfaEnabled && mfaStep === 'idle' && (
                        <Box p={4} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.200">
                            <Text fontSize="xs" color="gray.700" mb={3}>
                                Two-factor authentication adds a rolling 6-digit verification layer every time you sign in.
                            </Text>
                            <Button
                                size="sm"
                                bg="#1769FF"
                                color="white"
                                _hover={{ bg: '#0E56D8' }}
                                borderRadius="xl"
                                loading={mfaBusy}
                                fontWeight="700"
                                onClick={handleStartMfaSetup}
                            >
                                Enable 2FA Authenticator
                            </Button>
                        </Box>
                    )}

                    {mfaStep === 'setup' && mfaSetupData && (
                        <form onSubmit={handleConfirmMfa}>
                            <VStack align="stretch" gap={3.5} p={4} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#BFDBFE">
                                <Text fontSize="xs" fontWeight="800" color="#0A1128">
                                    Step 1: Scan QR Code or Copy Secret Key
                                </Text>
                                {mfaSetupData.qr_svg && (
                                    <Box
                                        bg="white"
                                        p={3}
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor="gray.200"
                                        alignSelf="center"
                                        dangerouslySetInnerHTML={{ __html: mfaSetupData.qr_svg }}
                                    />
                                )}
                                <Box bg="white" p={2.5} borderRadius="lg" borderWidth="1px" borderColor="gray.200">
                                    <Text fontSize="2xs" color="gray.500" fontWeight="700">MANUAL SECRET KEY</Text>
                                    <Text fontSize="xs" fontFamily="mono" fontWeight="800" color="#0A1128" wordBreak="break-all">
                                        {mfaSetupData.secret}
                                    </Text>
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>
                                        Step 2: Enter 6-Digit Authenticator Code
                                    </Text>
                                    <Input
                                        size="sm"
                                        bg="white"
                                        borderRadius="xl"
                                        placeholder="e.g. 123456"
                                        value={mfaOtp}
                                        onChange={(e) => setMfaOtp(e.target.value)}
                                        maxLength={6}
                                        required
                                    />
                                </Box>
                                <HStack gap={2}>
                                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setMfaStep('idle')}>
                                        Cancel
                                    </Button>
                                    <Button type="submit" size="sm" bg="#10B981" color="white" borderRadius="xl" loading={mfaBusy} fontWeight="700">
                                        Verify & Activate 2FA
                                    </Button>
                                </HStack>
                            </VStack>
                        </form>
                    )}

                    {mfaStep === 'recovery' && recoveryCodes.length > 0 && (
                        <VStack align="stretch" gap={3} p={4} bg="#ECFDF5" borderRadius="xl" borderWidth="1px" borderColor="#A7F3D0">
                            <Text fontSize="xs" fontWeight="800" color="#065F46">
                                Save Your Single-Use Recovery Codes
                            </Text>
                            <Grid templateColumns="repeat(2, 1fr)" gap={2}>
                                {recoveryCodes.map((rc) => (
                                    <Box key={rc} bg="white" px={2.5} py={1.5} borderRadius="lg" fontSize="xs" fontFamily="mono" fontWeight="700" color="#0A1128">
                                        {rc}
                                    </Box>
                                ))}
                            </Grid>
                            <Button size="xs" bg="#047857" color="white" borderRadius="xl" onClick={() => setMfaStep('idle')}>
                                Done, I Saved These Codes
                            </Button>
                        </VStack>
                    )}

                    {mfaEnabled && mfaStep === 'idle' && (
                        <VStack align="stretch" gap={3}>
                            <Box p={3.5} bg="#ECFDF5" borderRadius="xl" borderWidth="1px" borderColor="#A7F3D0">
                                <HStack gap={2}>
                                    <CheckIcon size={16} color="#047857" />
                                    <Text fontSize="xs" fontWeight="700" color="#047857">
                                        Two-Factor Authentication is active and protecting your account.
                                    </Text>
                                </HStack>
                            </Box>
                            <HStack gap={2} flexWrap="wrap">
                                <Button size="xs" variant="outline" borderRadius="xl" onClick={() => { setMfaPassword(''); setMfaOtp(''); setMfaStep('regenerate'); }}>
                                    Regenerate Recovery Codes
                                </Button>
                                <Button size="xs" variant="outline" colorPalette="red" borderRadius="xl" onClick={() => { setMfaPassword(''); setMfaOtp(''); setMfaStep('disable'); }}>
                                    Disable 2FA
                                </Button>
                            </HStack>
                        </VStack>
                    )}

                    {(mfaStep === 'disable' || mfaStep === 'regenerate') && (
                        <form onSubmit={mfaStep === 'disable' ? handleDisableMfa : handleRegenerateCodes}>
                            <VStack align="stretch" gap={3} p={4} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.200">
                                <Text fontSize="xs" fontWeight="800" color="#0A1128">
                                    {mfaStep === 'disable' ? 'Confirm Disable Two-Factor Authentication' : 'Regenerate Recovery Codes'}
                                </Text>
                                <Input
                                    type="password"
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Current Account Password"
                                    value={mfaPassword}
                                    onChange={(e) => setMfaPassword(e.target.value)}
                                    required
                                />
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="6-digit Authenticator Code"
                                    value={mfaOtp}
                                    onChange={(e) => setMfaOtp(e.target.value)}
                                    maxLength={6}
                                    required
                                />
                                <HStack gap={2}>
                                    <Button size="xs" variant="ghost" onClick={() => setMfaStep('idle')}>Cancel</Button>
                                    <Button
                                        type="submit"
                                        size="xs"
                                        bg={mfaStep === 'disable' ? '#DC2626' : '#0A1128'}
                                        color="white"
                                        borderRadius="xl"
                                        loading={mfaBusy}
                                    >
                                        {mfaStep === 'disable' ? 'Confirm Disable 2FA' : 'Generate New Codes'}
                                    </Button>
                                </HStack>
                            </VStack>
                        </form>
                    )}
                </Box>

                {/* 3. Change Email Address Card */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6} boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)">
                    <Flex justify="space-between" align="center" mb={1}>
                        <HStack gap={2.5}>
                            <MailIcon size={18} color="#1769FF" />
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Change Email Address</Heading>
                        </HStack>
                        <Badge colorPalette={overview?.email_verified ? 'green' : 'orange'} fontSize="2xs">
                            {overview?.email_verified ? 'Verified' : 'Unverified'}
                        </Badge>
                    </Flex>
                    <Text fontSize="xs" color="gray.500" mb={4}>
                        Current email: <strong>{user?.email}</strong>
                    </Text>

                    {pendingEmail ? (
                        <form onSubmit={handleVerifyEmailChange}>
                            <VStack align="stretch" gap={3} p={4} bg="#EFF6FF" borderRadius="xl" borderWidth="1px" borderColor="#BFDBFE">
                                <Text fontSize="xs" fontWeight="700" color="#1E3A8A">
                                    Pending Email Change: <strong>{pendingEmail}</strong>
                                </Text>
                                {emailDevCode && (
                                    <Text fontSize="2xs" fontFamily="mono" bg="white" p={2} borderRadius="lg" color="#1D4ED8">
                                        Local Verification Code: <strong>{emailDevCode}</strong>
                                    </Text>
                                )}
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Enter 6-digit verification code"
                                    value={emailCode}
                                    onChange={(e) => setEmailCode(e.target.value)}
                                    maxLength={6}
                                    required
                                />
                                <HStack gap={2}>
                                    <Button type="submit" size="xs" bg="#1769FF" color="white" borderRadius="xl" loading={emailBusy}>
                                        Verify & Update Email
                                    </Button>
                                    <Button size="xs" variant="outline" borderRadius="xl" onClick={handleCancelEmailChange} disabled={emailBusy}>
                                        Cancel Request
                                    </Button>
                                </HStack>
                            </VStack>
                        </form>
                    ) : (
                        <form onSubmit={handleEmailChangeRequest}>
                            <VStack align="stretch" gap={3}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>New Email Address</Text>
                                    <Input
                                        type="email"
                                        size="sm"
                                        borderRadius="xl"
                                        placeholder="newemail@example.com"
                                        value={emailForm.new_email}
                                        onChange={(e) => setEmailForm({ ...emailForm, new_email: e.target.value })}
                                        required
                                    />
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Confirm Current Password</Text>
                                    <Input
                                        type="password"
                                        size="sm"
                                        borderRadius="xl"
                                        value={emailForm.current_password}
                                        onChange={(e) => setEmailForm({ ...emailForm, current_password: e.target.value })}
                                        required
                                    />
                                </Box>
                                <Button type="submit" size="sm" variant="outline" borderColor="#1769FF" color="#1769FF" borderRadius="xl" loading={emailBusy} fontWeight="700">
                                    Send Verification Code
                                </Button>
                            </VStack>
                        </form>
                    )}
                </Box>

                {/* 4. Change Phone Number Card */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6} boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)">
                    <Flex justify="space-between" align="center" mb={1}>
                        <HStack gap={2.5}>
                            <PhoneIcon size={18} color="#10B981" />
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Change & Verify Phone Number</Heading>
                        </HStack>
                        <Badge colorPalette={overview?.phone_verified ? 'green' : 'gray'} fontSize="2xs">
                            {overview?.phone_verified ? 'Verified' : 'Unverified'}
                        </Badge>
                    </Flex>
                    <Text fontSize="xs" color="gray.500" mb={4}>
                        Current phone: <strong>{user?.phone || 'Not configured'}</strong>
                    </Text>

                    {pendingPhone ? (
                        <form onSubmit={handleVerifyPhoneChange}>
                            <VStack align="stretch" gap={3} p={4} bg="#ECFDF5" borderRadius="xl" borderWidth="1px" borderColor="#A7F3D0">
                                <Text fontSize="xs" fontWeight="700" color="#065F46">
                                    Pending Phone Verification: <strong>{pendingPhone}</strong>
                                </Text>
                                {phoneDevCode && (
                                    <Text fontSize="2xs" fontFamily="mono" bg="white" p={2} borderRadius="lg" color="#047857">
                                        Local Verification Code: <strong>{phoneDevCode}</strong>
                                    </Text>
                                )}
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Enter 6-digit verification code"
                                    value={phoneCode}
                                    onChange={(e) => setPhoneCode(e.target.value)}
                                    maxLength={6}
                                    required
                                />
                                <HStack gap={2}>
                                    <Button type="submit" size="xs" bg="#10B981" color="white" borderRadius="xl" loading={phoneBusy}>
                                        Verify & Save Phone
                                    </Button>
                                    <Button size="xs" variant="outline" borderRadius="xl" onClick={handleCancelPhoneChange} disabled={phoneBusy}>
                                        Cancel Request
                                    </Button>
                                </HStack>
                            </VStack>
                        </form>
                    ) : (
                        <form onSubmit={handlePhoneChangeRequest}>
                            <VStack align="stretch" gap={3}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>New Phone Number</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        placeholder="+8801XXXXXXXXX"
                                        value={phoneForm.new_phone}
                                        onChange={(e) => setPhoneForm({ ...phoneForm, new_phone: e.target.value })}
                                        required
                                    />
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Confirm Current Password</Text>
                                    <Input
                                        type="password"
                                        size="sm"
                                        borderRadius="xl"
                                        value={phoneForm.current_password}
                                        onChange={(e) => setPhoneForm({ ...phoneForm, current_password: e.target.value })}
                                        required
                                    />
                                </Box>
                                <Button type="submit" size="sm" variant="outline" borderColor="#10B981" color="#047857" borderRadius="xl" loading={phoneBusy} fontWeight="700">
                                    Send Phone Verification Code
                                </Button>
                            </VStack>
                        </form>
                    )}
                </Box>
            </Grid>

            {/* 5. Account Security Information & Audit Events */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6} boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)">
                <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={2}>
                    <Box>
                        <Heading fontSize="md" fontWeight="800" color="#0A1128">Account Security Information</Heading>
                        <Text fontSize="xs" color="gray.500">Live security posture and recent credential audit trail.</Text>
                    </Box>
                    {onNavigate && (
                        <Button size="xs" variant="outline" borderRadius="xl" onClick={() => onNavigate('Profile')}>
                            View KYC Status in Overview →
                        </Button>
                    )}
                </Flex>

                <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap={3} mb={5}>
                    {[
                        { label: 'Member ID', value: user?.user_id_string || `#${user?.id}` },
                        { label: 'Account Status', value: overview?.account_status || user?.status || 'Active' },
                        { label: 'KYC Status', value: overview?.verification_status || user?.verification_status || 'NOT_VERIFIED' },
                        { label: 'Member Since', value: formatShortDate(overview?.member_since || user?.created_at) },
                    ].map((cell) => (
                        <Box key={cell.label} p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.100">
                            <Text fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">{cell.label}</Text>
                            <Text fontSize="xs" fontWeight="800" color="#0A1128" mt={0.5}>{cell.value}</Text>
                        </Box>
                    ))}
                </Grid>

                {overview?.recent_events?.length > 0 && (
                    <Box>
                        <Text fontSize="xs" fontWeight="800" color="#0A1128" mb={2}>Recent Security Activity</Text>
                        <VStack align="stretch" gap={2}>
                            {overview.recent_events.map((ev, idx) => (
                                <Flex key={idx} justify="space-between" align="center" p={2.5} bg="#F8FAFC" borderRadius="lg" fontSize="xs" gap={2} flexWrap="wrap">
                                    <Box>
                                        <Text fontWeight="700" color="#0A1128">{ev.message}</Text>
                                        <Text fontSize="2xs" color="gray.500">{ev.event}{ev.ip ? ` • IP ${ev.ip}` : ''}</Text>
                                    </Box>
                                    <Text fontSize="2xs" color="gray.500">{formatShortDate(ev.timestamp)}</Text>
                                </Flex>
                            ))}
                        </VStack>
                    </Box>
                )}
            </Box>
        </VStack>
    );
};

export default SecurityModule;
