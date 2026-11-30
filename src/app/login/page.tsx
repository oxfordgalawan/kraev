import Image from 'next/image';
import { LoginForm } from '@/components/login-form';
import { LoginShell } from '@/components/login-shell';
import { getLogoUrl } from '@/services/logo-service';

export default async function LoginPage() {
    const logoUrl = getLogoUrl();

    return (
        <LoginShell>
            <Image
                src={logoUrl}
                alt="KRAEV logo"
                width={280}
                height={140}
                className="mx-auto h-auto w-full max-w-[280px] rounded-lg object-contain"
                priority
            />
            <LoginForm />
        </LoginShell>
    );
}
