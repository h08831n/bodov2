import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import {
  ComboBox,
  ProgressJob,
  ConfirmDialog,
  LtrText,
  Button,
  ToastProvider,
  useToast,
} from '../index.js';

const ComboMeta: Meta<typeof ComboBox> = {
  title: 'Forms/ComboBox',
  component: ComboBox,
  tags: ['autodocs'],
};

export default ComboMeta;

export const CustomerComboBox: StoryObj<typeof ComboBox> = {
  render: () => {
    const [val, setVal] = React.useState('');
    return (
      <div dir="rtl" className="max-w-sm p-4">
        <ComboBox
          label="انتخاب مشتری"
          value={val}
          onChange={(next) => setVal(next)}
          options={[
            { value: 'c1', label: 'فولاد سازان البرز', subtitle: 'مشتری حقوقی — تهران' },
            { value: 'c2', label: 'بازرگانی آهن پارس', subtitle: 'مشتری حقوقی — اصفهان' },
          ]}
          emptyText="مخاطبی ثبت نشده است."
        />
      </div>
    );
  },
};

export const EmptyComboBox: StoryObj<typeof ComboBox> = {
  render: () => (
    <div dir="rtl" className="max-w-sm p-4">
      <ComboBox
        label="انتخاب مشتری"
        value=""
        onChange={() => undefined}
        options={[]}
        emptyText="مخاطبی یافت نشد."
      />
    </div>
  ),
};

export const JobProgressActive: StoryObj<typeof ProgressJob> = {
  render: () => (
    <div dir="rtl" className="max-w-md p-4 space-y-3">
      <ProgressJob
        title="ساخت دیتابیس erp_demo"
        status="active"
        percent={65}
        step="migrations"
        message="در حال اجرای مایگریشن‌های دیتابیس شرکت"
      />
      <LtrText className="text-xs">SQ-1405-00001</LtrText>
    </div>
  ),
};

const ToastDemoInner: React.FC = () => {
  const { showToast } = useToast();
  return (
    <div className="flex gap-2">
      <Button
        onClick={() =>
          showToast({
            title: 'شما دسترسی لازم برای انجام این عملیات را ندارید',
            requestId: 'req-98a1-42f0',
            variant: 'error',
          })
        }
      >
        نمایش خطای دسترسی
      </Button>
      <ConfirmDialog
        isOpen={false}
        onClose={() => undefined}
        onConfirm={() => undefined}
        title="تعویض دیتابیس شرکت"
        description="با تعویض دیتابیس، نشست فعلی بسته می‌شود."
      />
    </div>
  );
};

export const ToastNotificationDemo: StoryObj = {
  render: () => (
    <div dir="rtl" className="p-4">
      <ToastProvider>
        <ToastDemoInner />
      </ToastProvider>
    </div>
  ),
};
