import { useEffect, useState } from 'react';
import { X, Check, ShieldCheck, Heart } from 'lucide-react';
import type { JewelleryProduct } from '../data/products';
import { ResilientImage } from './ResilientImage';

interface ProductModalProps {
  product: JewelleryProduct | null;
  isWishlisted: boolean;
  onToggleWishlist: (productId: number) => void;
  onClose: () => void;
  onAddToBag: (product: JewelleryProduct, variant: string) => void;
}

export function ProductModal({
  product,
  isWishlisted,
  onToggleWishlist,
  onClose,
  onAddToBag,
}: ProductModalProps) {
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0] ?? '');
      setJustAdded(false);
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const activeVariant = selectedVariant || product.variants[0] || 'Standard';

  const handleAdd = () => {
    onAddToBag(product, activeVariant);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B16]/55 backdrop-blur-[2px] p-4 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-modal-title"
    >
      <div
        className="relative w-full max-w-4xl bg-[#FAF8F4] border border-[#E5DEC9] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 w-10 h-10 flex items-center justify-center bg-[#FAF8F4]/90 border border-[#E5DEC9] text-[#1F1B16] hover:bg-[#1F1B16] hover:text-[#FAF8F4] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2 items-stretch">
          <div className="bg-[#F3EFE7] aspect-[4/3] md:aspect-auto md:min-h-[460px]">
            <ResilientImage
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#635B50] tracking-wide mb-2">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.material}</span>
                <span aria-hidden="true">·</span>
                <span>{product.weight}</span>
              </div>

              <h2
                id="pdp-modal-title"
                className="font-serif text-3xl sm:text-4xl text-[#1F1B16] leading-tight mb-3 text-balance"
              >
                {product.name}
              </h2>

              <div className="flex items-baseline gap-3 mb-5">
                <span className="text-xl font-semibold text-[#7C5C2B] tabular-nums">
                  ₹{product.price.toLocaleString('en-IN')}
                </span>
                <span className="text-xs text-[#635B50]">
                  {product.availability} · Incl. of all taxes
                </span>
              </div>

              <p className="text-sm sm:text-[15px] text-[#4A433A] leading-relaxed mb-6">
                {product.description}
              </p>

              <div className="mb-6">
                <p className="text-xs font-medium text-[#1F1B16] mb-2.5">
                  Select Option
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((variant) => {
                    const isSelected = activeVariant === variant;
                    return (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`px-3.5 py-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B] ${
                          isSelected
                            ? 'bg-[#1F1B16] text-[#FAF8F4] border-[#1F1B16]'
                            : 'bg-white text-[#1F1B16] border-[#DDD5C7] hover:border-[#9A743B]'
                        }`}
                      >
                        {variant}
                      </button>
                    );
                  })}
                </div>
              </div>

              <ul className="space-y-2 border-t border-[#E5DEC9] pt-5 text-xs text-[#635B50]">
                {product.details.map((detail) => (
                  <li key={detail} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="text-[#9A743B] leading-4"
                    >
                      —
                    </span>
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2 space-y-3">
              <div className="flex items-stretch gap-2.5">
                <button
                  type="button"
                  onClick={handleAdd}
                  className="flex-1 py-3.5 px-6 bg-[#9A743B] hover:bg-[#82602F] text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1B16]"
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Added to Shopping Bag</span>
                    </>
                  ) : (
                    <span>Add to Shopping Bag</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label={
                    isWishlisted
                      ? `Remove ${product.name} from wishlist`
                      : `Save ${product.name} to wishlist`
                  }
                  aria-pressed={isWishlisted}
                  className={`px-4 border transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B] ${
                    isWishlisted
                      ? 'bg-[#F3EFE7] border-[#9A743B] text-[#9A743B]'
                      : 'bg-white border-[#DDD5C7] text-[#4A433A] hover:border-[#9A743B] hover:text-[#9A743B]'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${isWishlisted ? 'fill-[#9A743B]' : ''}`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-[#635B50]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#7C5C2B]" />
                <span>Complimentary insured shipping over ₹2,500</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
