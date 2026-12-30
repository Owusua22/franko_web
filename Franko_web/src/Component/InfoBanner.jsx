import ProductImage from "./ProductImage";
import { peekPublicRead } from "../utils/publicReadCache";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getHomePageAdvertisment } from "../Redux/Slice/advertismentSlice";

const BANNER_PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 400'%3E%3Crect width='1200' height='400' fill='%23f3f4f6'/%3E%3C/svg%3E";

const InfoBanner = () => {
  const dispatch = useDispatch();
  const { advertisments } = useSelector((state) => state.advertisment);
  const backendBaseURL = "https://testing.frankotrading.com";
  const targetFileId = "dceed369-a7fe-4058-8e62-5ab61df74514";

  const [homePageAd, setHomePageAd] = useState(() => {
    const response = peekPublicRead({ endpoint: '/Advertisement/GetAdvertisment', AdsName: 'Home Page' });
    const rows = Array.isArray(response?.data) ? response.data : response?.data?.data;
    return (Array.isArray(rows) ? rows : []).find(ad => ad.fileId === targetFileId) || null;
  });

  useEffect(() => {
    dispatch(getHomePageAdvertisment("Home Page"));
  }, [dispatch]);

  useEffect(() => {
    const matchingAd = (Array.isArray(advertisments) ? advertisments : []).find((ad) => ad.fileId === targetFileId);
    if (matchingAd) {
      setHomePageAd(matchingAd);
    }
  }, [advertisments]);

  const imageUrl = homePageAd?.fileName
    ? `${backendBaseURL}/Media/Ads/${String(homePageAd.fileName).split("\\").pop()}`
    : BANNER_PLACEHOLDER;

  return (
    <div className="mx-auto px-4 md:px-8 mt-3">
      <a
        href={homePageAd?.adsNote || "#"}
        aria-label={homePageAd?.adsTitle || "View promotional offer"}
        className="block relative aspect-[3/1] overflow-hidden rounded-lg shadow-lg group bg-gray-100"
      >
        <ProductImage proxyWidth={1600}
          fallbackSrc={BANNER_PLACEHOLDER}
          loading="lazy"
          decoding="async"
          src={imageUrl}
          alt="Advertisement Banner"
          width={1200}
          height={400}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </a>
    </div>
  );
};

export default InfoBanner;