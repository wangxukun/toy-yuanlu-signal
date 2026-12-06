import type { Metadata } from 'next';
import { Silkscreen, JetBrains_Mono, Noto_Sans_SC } from 'next/font/google';
import './globals.css';

const silkscreen = Silkscreen({
  weight: ['400', '700'],
  subsets: ['latin'],
  variable: '--font-pixel',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  weight: ['400', '600', '700'],
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

const notoSansSC = Noto_Sans_SC({
  weight: ['400', '500', '700'],
  subsets: ['latin'],
  variable: '--font-sans-sc',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '电波破译局：远路信号 · SIGNAL: YUANLU',
  description:
    '基于远路播客原声分级资源的像素风英语听力破译游戏：听音破译、磁带拼接、盲听解码、Roguelite电波插件与橙色错词检修室。',
  openGraph: {
    title: '电波破译局：远路信号 · SIGNAL: YUANLU',
    description:
      '登上深夜像素列车「远路号」，收听分级英语播客原声，击退静电噪点，点亮全球像素磁带收藏墙。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '电波破译局：远路信号 · SIGNAL: YUANLU',
    description:
      '基于远路播客原声分级资源的像素风英语听力破译游戏。',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      className={`${silkscreen.variable} ${jetbrainsMono.variable} ${notoSansSC.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#0B0F1A] text-[#E6ECF8] antialiased selection:bg-amber-500/30 selection:text-amber-200 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
