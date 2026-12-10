/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Button, Heading, Text } from 'npm:@react-email/components@0.0.22'
import { Shell, button, h1, small, text } from './layout.tsx'

interface InviteEmailProps {
  confirmationUrl: string
  fullName?: string
  roleLabel?: string
  invitedByName?: string
  invitedAt?: string
}

export const InviteEmail = ({
  confirmationUrl,
  fullName,
  roleLabel,
  invitedByName,
  invitedAt,
}: InviteEmailProps) => (
  <Shell preview="Your NewLight account is ready. Set your password to sign in.">
    <Heading style={h1}>
      {fullName ? `Welcome to NewLight, ${fullName}` : 'Hi there, welcome to NewLight'}
    </Heading>
    <Text style={text}>
      {invitedByName || 'Your admin'} added you to the NewLight Command Center as{' '}
      <strong>{roleLabel || 'Team member'}</strong>. Click below to set your password and sign in.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Set up my account
    </Button>
    <Text style={small}>
      {invitedAt ? `Invite sent ${invitedAt}. ` : ''}This link expires in 24 hours. If it has
      expired, ask your admin to resend it or set a password for you.
    </Text>
  </Shell>
)

export default InviteEmail
