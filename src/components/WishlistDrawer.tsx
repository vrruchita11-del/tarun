import { useState } from 'react';
import { X, Heart, ShoppingBag, Check, Trash2 } from 'lucide-react';
import type { JewelleryProduct } from '../data/products';
import { ResilientImage } from './ResilientImage';

interface WishlistDrawerProps {
  isOpen: boolean;
  items: JewelleryProduct[];
  onClose: () => void;
  onRemoveFromWishlist: (productId: number) => void;
  onAddToBag: (product: JewelleryProduct) => void;
  onInspectProduct: (product: JewelleryProduct) => void;
}

export function WishlistDrawer({
  isOpen,
  items,
  onClose,
  onRemoveFromWishlist,
  onAddToBag,
  onInspectProduct,
}: WishlistDrawerProps) {
  const [addedIds, setAddedIds] = useState<number[]>([]);

  if (!isOpen) return null;

  const handleAdd = (product: JewelleryProduct) => {
    onAddToBag(product);
    setAddedIds((prev) =>
      prev.includes(product.id) ? prev : [...prev, product.id]
    );
    window.setTimeout(() => {
      setAddedIds((prev) => prev.filter((id) => id !== product.id));
    }, 1200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1F1B16]/45 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Wishlist"
    >
      <aside
        className="w-full max-w-md bg-[#FAF8F4] h-full shadow-2xl border-l border-[#E5DEC9] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E5DEC9] bg-white">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-serif text-2xl text-[#1F1B16]">
              Your Wishlist
            </h2>
            <span className="text-xs text-[#635B50] tabular-nums">
              ({items.length})
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close wishlist"
            className="w-9 h-9 flex items-center justify-center text-[#635B50] hover:text-[#1F1B16] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center py-12">
              <Heart
                className="w-10 h-10 text-[#9A743B]/60 mb-4"
                strokeWidth={1.25}
              />
              <p className="font-serif text-2xl text-[#1F1B16] mb-2">
                No saved pieces yet
              </p>
              <p className="text-sm text-[#635B50] max-w-[28ch] mb-6">
                Tap the heart icon on any piece in our collection to curate your personal edit.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  document
                    .getElementById('shop')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-6 py-2.5 bg-[#1F1B16] text-white text-xs font-medium tracking-wider uppercase hover:bg-[#9A743B] transition-colors cursor-pointer"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5DEC9]">
              {items.map((product) => {
                const isAdded = addedIds.includes(product.id);
                return (
                  <li key={product.id} className="py-4 flex gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onInspectProduct(product);
                      }}
                      className="w-22 h-22 bg-[#F3EFE7] shrink-0 overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A743B]"
                    >
                      <ResilientImage
                        src={product.image}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onInspectProduct(product);
                            }}
                            className="text-left cursor-pointer group"
                          >
                            <h3 className="font-serif text-lg text-[#1F1B16] group-hover:text-[#7C5C2B] transition-colors leading-snug">
                              {product.name}
                            </h3>
                          </button>

                          <button
                            type="button"
                            onClick={() => onRemoveFromWishlist(product.id)}
                            aria-label={`Remove ${product.name} from wishlist`}
                            className="p-1 text-[#635B50] hover:text-[#9A3B3B] transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-xs text-[#635B50] mt-0.5">
                          {product.category} · {product.material}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 mt-3">
                        <span className="text-sm font-semibold text-[#1F1B16] tabular-nums">
                          ₹{product.price.toLocaleString('en-IN')}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleAdd(product)}
                          className={`px-3.5 py-2 text-xs font-medium tracking-wider uppercase transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                            isAdded
                              ? 'bg-[#9A743B] text-white'
                              : 'bg-[#1F1B16] hover:bg-[#9A743B] text-white'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Added</span>
                            </>
                          ) : (
                            <>
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>Add to Bag</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 bg-white border-t border-[#E5DEC9]">
            <button
              type="button"
              onClick={() => {
                items.forEach((product) => onAddToBag(product));
                onClose();
              }}
              className="w-full py-3.5 px-6 bg-[#9A743B] hover:bg-[#82602F] text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors cursor-pointer"
            >
              Add All to Bag ({items.length})
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
