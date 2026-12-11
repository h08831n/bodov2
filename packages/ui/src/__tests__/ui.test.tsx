import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import {
  SamplePlaceholder,
  ComboBox,
  ProgressJob,
  ConfirmDialog,
  ToastProvider,
  useToast,
  LtrText,
} from '../index.js';

describe('UI Components', () => {
  it('renders SamplePlaceholder with given label', () => {
    render(<SamplePlaceholder label="دکمه نمونه" />);
    expect(screen.getByText('دکمه نمونه')).toBeDefined();
  });

  it('renders ComboBox empty state and selects an option', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ComboBox
        label="مشتری"
        value=""
        options={[]}
        onChange={onChange}
        emptyText="مخاطبی ثبت نشده است"
      />,
    );

    fireEvent.click(screen.getByRole('combobox'));
    expect(screen.getByText('مخاطبی ثبت نشده است')).toBeDefined();

    rerender(
      <ComboBox
        label="مشتری"
        value=""
        options={[{ value: '1', label: 'فولاد کاوه', subtitle: 'اصفهان' }]}
        onChange={onChange}
        emptyText="مخاطبی ثبت نشده است"
      />,
    );

    fireEvent.click(screen.getByText('فولاد کاوه'));
    expect(onChange).toHaveBeenCalledWith('1', {
      value: '1',
      label: 'فولاد کاوه',
      subtitle: 'اصفهان',
    });
  });

  it('renders ProgressJob and LtrText with bidi isolation', () => {
    render(
      <div>
        <ProgressJob title="بکاپ دیتابیس" status="active" percent={40} message="در حال تهیه دامپ" />
        <LtrText>SO-1405-00001</LtrText>
      </div>,
    );
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
    expect(screen.getByText('SO-1405-00001').tagName.toLowerCase()).toBe('bdi');
  });

  it('shows toast with requestId and renders ConfirmDialog', () => {
    const Trigger: React.FC = () => {
      const { showToast } = useToast();
      return (
        <button
          type="button"
          onClick={() =>
            showToast({
              title: 'دسترسی ندارید',
              requestId: 'req-1234',
              variant: 'error',
              durationMs: 0,
            })
          }
        >
          نمایش اعلان
        </button>
      );
    };

    const onConfirm = vi.fn();
    render(
      <ToastProvider>
        <Trigger />
        <ConfirmDialog
          isOpen={true}
          onClose={() => undefined}
          onConfirm={onConfirm}
          title="خروج و تعویض دیتابیس"
          description="هر دیتابیس نشست مستقل دارد."
          confirmLabel="خروج و تعویض"
        />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('نمایش اعلان'));
    expect(screen.getByRole('alert')).toBeDefined();
    expect(screen.getByText('req-1234')).toBeDefined();

    fireEvent.click(screen.getByText('خروج و تعویض'));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
