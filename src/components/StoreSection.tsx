import { ExternalLink, ShoppingBag } from 'lucide-react';

const STORE_URL = 'https://csmarin.stores.jp';

export function StoreSection() {
  return (
    <section className="space-y-6">
      <div className="relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 csm-leaf border border-slate-200 shadow-xs">
        <img
          src="/assets/aistudio/___________f93de22f.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="hidden sm:block absolute -right-10 -bottom-12 w-44 h-auto opacity-[0.07] pointer-events-none select-none"
        />
        <div className="flex items-center gap-4 relative z-10">
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 csm-leaf-sm shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <img
                src="/assets/aistudio/csmstores_29837ec1.png"
                alt="CSMストア storesネット店"
                referrerPolicy="no-referrer"
                className="h-9 w-auto object-contain"
              />
              <span className="text-xs text-slate-500">· 2番線 オフィシャルストア</span>
            </div>
            <p className="text-xs text-slate-600">
              クリエイティブスタジオ眞凛 公式オンラインストア
            </p>
          </div>
        </div>

        <a
          href={STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="relative z-10 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 csm-leaf-sm text-xs transition-colors whitespace-nowrap shrink-0"
        >
          <span>公式ストアを開く</span>
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      <div className="bg-white border border-slate-200 csm-leaf p-8 md:p-12 text-center space-y-5 shadow-xs">
        <img
          src="/assets/aistudio/csmstores_29837ec1.png"
          alt="CSMストア storesネット店"
          referrerPolicy="no-referrer"
          className="h-14 md:h-16 w-auto object-contain mx-auto"
        />
        <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          商品のラインナップ・在庫状況・ご購入手続きは、STORES公式ショップにてご確認いただけます。
        </p>
        <div>
          <a
            href={STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-3 csm-leaf-sm text-sm transition-colors"
          >
            <span>CSMストアへ移動</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
