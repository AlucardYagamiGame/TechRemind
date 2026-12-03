import { useState } from 'react';
import { useI18n } from '../hooks/useI18n.ts';
import { EyeIcon } from './icons.tsx';
import { TextField, type TextFieldProps } from './TextField.tsx';
import { classes } from '../lib/classes.ts';

type PasswordFieldProps = Omit<
  TextFieldProps,
  'type' | 'trailing' | 'errorIcon'
>;

export function PasswordField(props: PasswordFieldProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      errorIcon={false}
      trailing={
        <button
          type="button"
          aria-label={t(
            visible ? 'auth.field.hidePassword' : 'auth.field.showPassword',
          )}
          onClick={() => setVisible((current) => !current)}
          className={classes(
            'absolute top-1/2 right-1 flex h-10 w-11 -translate-y-1/2',
            'cursor-pointer items-center justify-center rounded-lg text-muted',
          )}
        >
          <EyeIcon className="size-5" />
        </button>
      }
    />
  );
}
