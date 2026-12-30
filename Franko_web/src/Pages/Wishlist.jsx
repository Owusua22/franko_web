import ProductImage from "../Component/ProductImage";
import { getProductUrl } from "../utils/productSlug";
import { PRODUCT_PLACEHOLDER } from "../utils/imagePlaceholder";
import React, { useState , useEffect} from "react";
import { Helmet } from "react-helmet";
import { useNavigate } from "react-router-dom";
import { Heart, ShoppingBag, X, Plus, Star, Filter } from "lucide-react";
import { useSelector, useDispatch } from "react-redux";
import { removeFromWishlist } from "../Redux/Slice/wishlistSlice";

const Wishlist = () => {
  const wishlist = useSelector((state) => state.wishlist.items);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [sortBy, setSortBy] = useState("newest");
   useEffect(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

  const getImageUrl = (path) =>
    path?.includes("\\")
      ? `https://testing.frankotrading.com/Media/Products_Images/${path.split("\\").pop()}`
      : path || PRODUCT_PLACEHOLDER;

  const handleCardClick = (product) => {
    navigate(getProductUrl(product));
  };

  const handleRemove = (e, productID) => {
    e.stopPropagation();
    dispatch(removeFromWishlist(productID));
  };

  const sortedWishlist = [...wishlist].sort((a, b) => {
    switch (sortBy) {
      case "price-low":
        return parseFloat(a.price) - parseFloat(b.price);
      case "price-high":
        return parseFloat(b.price) - parseFloat(a.price);
      case "name":
        return String(a.productName || "").localeCompare(
          String(b.productName || "")
        );
      default:
        return 0;
    }
  });

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-100">
      <Helmet>
        <title>My Wishlist | Franko Trading</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      {/* Enhanced Header */}
      <div className="relative bg-gradient-to-r from-red-500 via-pink-500 to-red-600 overflow-hidden">
        <div className="absolute inset-0 bg-black/10"></div>
        <div className="absolute inset-0 bg-gradient-to-br from-transparent via-white/10 to-transparent"></div>

        <div className="relative max-w-7xl mx-auto px-6 py-4 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white/20 backdrop-blur-sm rounded-full mb-6 shadow-lg">
            <Heart className="w-8 h-8 text-white fill-current animate-pulse" />
          </div>

          <h1 className="text-2xl md:text-2xl font-bold mb-4 text-white drop-shadow-lg">
            My Wishlist
          </h1>

          <p className="text-sm md:text-lg text-white/90 max-w-2xl mx-auto leading-relaxed">
            {wishlist.length === 0
              ? "Curate your perfect collection of dream items"
              : `${wishlist.length} carefully selected item${wishlist.length !== 1 ? "s" : ""} awaiting your attention`}
          </p>

          {/* Decorative Elements */}
          <div className="absolute top-8 left-8 w-20 h-20 bg-white/10 rounded-full blur-xl"></div>
          <div className="absolute bottom-8 right-8 w-32 h-32 bg-white/5 rounded-full blur-2xl"></div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {wishlist.length === 0 ? (
          <div className="text-center py-20">
            <div className="relative inline-flex items-center justify-center w-32 h-32 mb-8">
              <div className="absolute inset-0 bg-gradient-to-r from-red-100 to-pink-100 rounded-full animate-pulse"></div>
              <div className="relative bg-white rounded-full p-6 shadow-lg">
                <ShoppingBag className="w-12 h-12 text-gray-400" />
              </div>
            </div>

            <h3 className="text-3xl font-bold text-gray-800 mb-4">
              Your wishlist awaits
            </h3>

            <p className="text-gray-600 max-w-md mx-auto leading-relaxed mb-8">
              Start exploring and add products that catch your eye. Your perfect finds are just a click away.
            </p>

            <button
              onClick={() => navigate('/products')}
              className="inline-flex items-center gap-2 bg-[#006738] hover:bg-[#007A41] text-white px-8 py-3 min-h-[44px] rounded text-[14px] font-bold transition shadow-sm"
            >
              <Plus className="w-5 h-5" />
              Start Shopping
            </button>
          </div>
        ) : (
          <>
            {/* Controls Bar */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8 p-6 bg-white rounded shadow-sm border border-[#e5e7eb]">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#FEF2F3] rounded">
                  <Heart className="w-5 h-5 text-red-500 fill-current" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">
                    {wishlist.length} Item{wishlist.length !== 1 ? "s" : ""}
                  </h2>
                  <p className="text-sm text-gray-500">Ready to purchase</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Filter className="w-4 h-4 text-gray-500" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="bg-white border border-[#e5e7eb] rounded px-4 py-2 text-[14px] focus:outline-none focus:border-[#006738]"
                >
                  <option value="newest">Newest First</option>
                  <option value="name">Name A-Z</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                </select>
              </div>
            </div>

            {/* Enhanced Product Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {sortedWishlist.map((item, index) => (
                <div
                  key={item.productID || index}
                  onClick={() => handleCardClick(item)}
                  className="group cursor-pointer bg-white rounded hover:shadow-sm transition overflow-hidden border border-[#e5e7eb] hover:border-[#006738] relative"
                >
                  {/* Enhanced Image Container */}
                  <div className="relative overflow-hidden aspect-square bg-gradient-to-br from-gray-50 to-gray-100">
                    <ProductImage proxyWidth={640}
                      src={getImageUrl(item.productImage)}
                      alt={item.productName}
                      width={300}
                      height={300}
                      decoding="async"
                      className="w-full h-full object-contain p-4 group-hover:scale-110 transition-transform duration-500"
                      loading="lazy"
                    />

                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>

                    {/* Enhanced Remove Button */}
                    <button
                      onClick={(e) => handleRemove(e, item.id || item.productID)}
                      className="absolute top-4 right-4 w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-lg hover:bg-red-50 hover:shadow-xl transition-all duration-200 transform hover:scale-110 opacity-0 group-hover:opacity-100"
                      title="Remove from wishlist"
                    >
                      <X className="w-4 h-4 text-red-500" />
                    </button>

                    {/* Wishlist Badge */}
                    <div className="absolute top-4 left-4 bg-[#BF1E30] text-white px-2 py-0.5 rounded text-[10px] font-bold uppercase flex items-center gap-1">
                      <Heart className="w-3 h-3 fill-current" />
                      Saved
                    </div>
                  </div>

                  {/* Enhanced Info Section */}
                  <div className="p-3 space-y-2 text-center">
                    <h3 className="text-[#1a1a1a] text-[15px] font-semibold leading-[1.35] line-clamp-2 group-hover:text-[#006738] transition-colors duration-200 min-h-[40.5px] text-center">
                      {item.productName}
                    </h3>

                    <div className="flex flex-col items-center justify-center gap-1">
                      <div className="text-[15px] font-black text-[#BF1E30]">
                        GH₵ {parseFloat(item.price).toFixed(2)}
                      </div>

                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 text-yellow-400 fill-current" />
                        <span className="text-xs text-gray-500">4.5</span>
                      </div>
                    </div>

                    {/* Action Button */}
                    <button className="w-full min-h-[38px] bg-[#006738] text-white py-2 rounded font-bold text-[13px] hover:bg-[#007A41] transition">
                      View Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
};

export default Wishlist;