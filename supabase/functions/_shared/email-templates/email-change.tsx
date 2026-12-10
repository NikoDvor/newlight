/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Button, Heading, Link, Text } from 'npm:@react-email/components@0.0.22'
import { Shell, button, h1, link, small, text } from './layout.tsx'

interface EmailChangeEmailProps {
  // oldEmail is the current address; newEmail is the one being confirmed.
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({ oldEmail, newEmail, confirmationUrl }: EmailChangeEmailProps) => (
  <Shell preview="Confirm your new NewLight email address.">
    <Heading style={h1}>Confirm your new email</Heading>
    <Text style={text}>
      You asked to change your NewLight email from{' '}
      <Link href={`mailto:${oldEmail}`} style={link}>
        {oldEmail}
      </Link>{' '}
      to{' '}
      <Link href={`mailto:${newEmail}`} style={link}>
        {newEmail}
      </Link>
      .
    </Text>
    <Button style={button} href={confirmationUrl}>
      Confirm email change
    </Button>
    <Text style={small}>
      If you didn't ask for this change, tell your admin and change your password right away.
    </Text>
  </Shell>
)

export default EmailChangeEmail
