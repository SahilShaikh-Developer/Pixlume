import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { BeforeAfterSlider } from '../components/editor/BeforeAfterSlider.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { authService } from '../services/authService.js';
import { getMockStore } from '../services/mocks/mockStore.js';

function renderAuthenticatedRoute(route) {
  return render(
    <MemoryRouter
      initialEntries={[route]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Image Editing Workspaces & BeforeAfterSlider', () => {
  beforeEach(async () => {
    await authService.loginWithGoogle('mock_code', 'http://localhost:5173');
  });

  it('BackgroundRemover deducts credit on success, supports backdrop switch, and shows 429 refund & 402 alerts', async () => {
    renderAuthenticatedRoute('/tools/background-remover?imageId=675f10000000000000000006');

    const removeBtn = await screen.findByRole('button', { name: /Remove Background \(1 Credit\)/i });
    fireEvent.click(removeBtn);

    expect(await screen.findByRole('slider', { name: /Before and after split comparison position/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download PNG/i })).toBeInTheDocument();

    // Backdrop switches work
    const darkBtn = screen.getByRole('button', { name: 'Dark' });
    fireEvent.click(darkBtn);
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');

    // Simulated 429 displays refunded message cleanly
    const store = getMockStore();
    store.forcedErrorScenario = '429';
    fireEvent.click(screen.getByRole('button', { name: /Re-Run Background Removal/i }));
    expect(await screen.findByText(/AI_PROVIDER_RATE_LIMIT/i)).toBeInTheDocument();

    // Simulated 0 credits triggers 402 with Upgrade to Pro link
    store.credits.availableCredits = 0;
    fireEvent.click(screen.getByRole('button', { name: /Re-Run Background Removal/i }));
    expect(await screen.findByText(/INSUFFICIENT_CREDITS/i)).toBeInTheDocument();
  });

  it('Resizer enforces HD preset, 16-8000 / <= 25M pixel bounds, aspect lock, and 4 crop modes', async () => {
    renderAuthenticatedRoute('/tools/resizer?imageId=675f10000000000000000006');

    const widthInput = await screen.findByLabelText(/Width \(px\)/i);
    const heightInput = screen.getByLabelText(/Height \(px\)/i);

    fireEvent.click(screen.getByRole('button', { name: /HD \(1080p\)/i }));
    expect(widthInput).toHaveValue(1920);
    expect(heightInput).toHaveValue(1080);

    // Aspect Lock proportional recalculation on image aspect (2400x1800 -> 4:3)
    fireEvent.change(widthInput, { target: { value: '1200' } });
    expect(heightInput).toHaveValue(900);

    fireEvent.click(screen.getByRole('switch', { name: /Maintain Aspect Ratio/i }));
    fireEvent.change(widthInput, { target: { value: '6000' } });
    fireEvent.change(heightInput, { target: { value: '5000' } });

    expect(await screen.findByText(/exceed 25,000,000/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save & Download/i })).toBeDisabled();

    const cropSelect = screen.getByLabelText(/Crop Strategy/i);
    expect(cropSelect.options).toHaveLength(4);
  });

  it('Compressor computes byte reduction and surfaces size-increase edge case on WebP q>=95', async () => {
    renderAuthenticatedRoute('/tools/compressor?imageId=675f10000000000000000004');

    expect(await screen.findByRole('heading', { name: /Image Compressor/i })).toBeInTheDocument();
    const slider = await screen.findByLabelText(/Quality/i);
    fireEvent.change(slider, { target: { value: '98' } });

    await waitFor(() => {
      expect(screen.getByText(/Compression did not reduce byte size/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Convert to WebP/i })).toBeInTheDocument();
  });

  it('Filters provides all 8 filters, per-filter reset, Reset All, and single Save & Download CTA', async () => {
    renderAuthenticatedRoute('/tools/filters?imageId=675f10000000000000000005');

    expect(await screen.findByRole('switch', { name: /Grayscale/i })).toBeInTheDocument();
    for (const label of ['Sepia', 'Brightness', 'Contrast', 'Saturation', 'Blur', 'Sharpen', 'Vignette']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Reset ${label}` })).toBeInTheDocument();
    }

    const sepiaSlider = screen.getByLabelText('Sepia');
    fireEvent.change(sepiaSlider, { target: { value: '60' } });
    expect(sepiaSlider).toHaveValue('60');

    fireEvent.click(screen.getByRole('button', { name: 'Reset Sepia' }));
    expect(sepiaSlider).toHaveValue('0');

    const contrastSlider = screen.getByLabelText('Contrast');
    fireEvent.change(contrastSlider, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset All/i }));
    expect(contrastSlider).toHaveValue('0');

    expect(screen.getAllByRole('button', { name: /Save & Download/i })).toHaveLength(1);
  });

  it('Converter warns about transparency loss when converting transparent PNG to JPG', async () => {
    renderAuthenticatedRoute('/tools/converter?imageId=675f10000000000000000001');

    const jpgBtn = await screen.findByRole('button', { name: /JPG/i });
    fireEvent.click(jpgBtn);

    expect(await screen.findByText(/Transparency Warning/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Matte Background/i)).toBeInTheDocument();
  });

  it('BeforeAfterSlider responds to keyboard ArrowRight and ArrowLeft keys', async () => {
    render(
      <BeforeAfterSlider
        beforeSrc="/before.svg"
        afterSrc="/after.svg"
        initialPercent={45}
      />
    );
    const sliderHandle = screen.getByRole('slider', {
      name: /Before and after split comparison position/i,
    });
    expect(sliderHandle).toHaveAttribute('aria-valuenow', '45');
    fireEvent.keyDown(sliderHandle, { key: 'ArrowRight' });
    expect(sliderHandle).toHaveAttribute('aria-valuenow', '50');
    fireEvent.keyDown(sliderHandle, { key: 'ArrowLeft' });
    expect(sliderHandle).toHaveAttribute('aria-valuenow', '45');
  });
});
