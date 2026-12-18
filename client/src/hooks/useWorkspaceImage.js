import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { imageService } from '../services/imageService.js';

export function useWorkspaceImage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const imageIdFromUrl = searchParams.get('imageId');

  const [activeImage, setActiveImage] = useState(null);
  const [loadingImage, setLoadingImage] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [showPicker, setShowPicker] = useState(false);

  const loadInitialImage = useCallback(async () => {
    setLoadingImage(true);
    setLoadError(null);
    try {
      if (imageIdFromUrl) {
        const img = await imageService.getImageById(imageIdFromUrl);
        setActiveImage(img);
        setShowPicker(false);
      } else {
        const { images } = await imageService.getImages({ limit: 1, sort: 'newest' });
        if (images.length > 0) {
          setActiveImage(images[0]);
          setShowPicker(false);
        } else {
          setActiveImage(null);
          setShowPicker(true);
        }
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load workspace image.');
      setActiveImage(null);
    } finally {
      setLoadingImage(false);
    }
  }, [imageIdFromUrl]);

  useEffect(() => {
    loadInitialImage();
  }, [loadInitialImage]);

  const selectImage = useCallback(
    (img) => {
      if (!img) return;
      setActiveImage(img);
      setShowPicker(false);
      setLoadError(null);
      setSearchParams({ imageId: img.id }, { replace: true });
    },
    [setSearchParams]
  );

  return {
    activeImage,
    loadingImage,
    loadError,
    showPicker,
    setShowPicker,
    selectImage,
    reloadImage: loadInitialImage,
  };
}
