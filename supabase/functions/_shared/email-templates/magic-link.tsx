/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Button, Heading, Text } from 'npm:@react-email/components@0.0.22'
import { Shell, button, h1, small, text } from './layout.tsx'

interface MagicLinkEmailProps {
  confirmationUrl: string
}

export const MagicLinkEmail = ({ confirmationUrl }: MagicLinkEmailProps) => (
  <Shell preview="Your NewLight sign-in link.">
    <Heading style={h1}>Your NewLight sign-in link</Heading>
    <Text style={text}>Click below to sign in to NewLight. This link expires shortly.</Text>
    <Button style={button} href={confirmationUrl}>
      Sign in
    </Button>
    <Text style={small}>If you didn't ask for this link, you can ignore this email.</Text>
  </Shell>
)

export default MagicLinkEmail
