/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Button, Heading, Text } from 'npm:@react-email/components@0.0.22'
import { Shell, button, h1, small, text } from './layout.tsx'

interface RecoveryEmailProps {
  confirmationUrl: string
  requestedAt?: string
}

export const RecoveryEmail = ({ confirmationUrl, requestedAt }: RecoveryEmailProps) => (
  <Shell preview="Choose a new password for your NewLight account.">
    <Heading style={h1}>Reset your NewLight password</Heading>
    <Text style={text}>
      We received a request to reset the password for your NewLight account. Click below to choose
      a new one.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Choose a new password
    </Button>
    <Text style={small}>
      {requestedAt ? `Requested ${requestedAt}. ` : ''}If you didn't ask for this, you can ignore
      this email and your password stays the same.
    </Text>
  </Shell>
)

export default RecoveryEmail
