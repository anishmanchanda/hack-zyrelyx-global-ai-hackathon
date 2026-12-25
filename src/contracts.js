// Tool contracts. undo: 'exact' (as if it never happened), a make-up tool name with its remaining cost, or null (cannot be undone).
// stranded: cost in dollars if the plan fails later and this effect stays. fail: chance that the call fails for good.
// reads / writes: what the call touches, filled in from its arguments. key: accepts an idempotency key. lookup: its status can be checked.
const t = (does, args, reads, writes, undo, stranded, fail, key = true, lookup = true) => ({ does, args, reads, writes, undo, stranded, fail, key, lookup })
export const TOOLS = {
  // checks and reads: nothing to undo
  get_customer: t('Look up a customer record', ['customer'], ['customer:{customer}'], [], 'exact', 0, .01),
  get_order: t('Look up an order', ['order'], ['order:{order}'], [], 'exact', 0, .01),
  check_stock: t('Check stock for an item', ['item'], ['stock:{item}'], [], 'exact', 0, .02),
  validate_address: t('Check that a delivery address exists', ['customer'], ['customer:{customer}'], [], 'exact', 0, .08),
  check_credit: t('Run a credit check', ['customer'], ['customer:{customer}'], [], 'exact', 0, .1),
  run_tests: t('Run the test suite on a release', ['release'], ['release:{release}'], [], 'exact', 0, .12),
  check_calendar: t('Find a free slot for the attendees', ['people'], ['calendar:{people}'], [], 'exact', 0, .06),
  // can be undone exactly
  reserve_stock: t('Hold stock for an order', ['item', 'order'], ['stock:{item}'], ['hold:{order}'], 'exact', 0, .05),
  update_record: t('Change fields in a customer record', ['customer', 'fields'], [], ['customer:{customer}'], 'exact', 0, .03),
  create_ticket: t('Open a support or work ticket', ['subject'], [], ['ticket:{subject}'], 'exact', 0, .02),
  create_account: t('Create a user account', ['person'], [], ['account:{person}'], 'exact', 0, .04),
  grant_access: t('Give a person access to a system', ['person', 'system'], ['account:{person}'], ['access:{person}:{system}'], 'exact', 0, .06),
  revoke_access: t('Remove a person\'s access to a system', ['person', 'system'], [], ['access:{person}:{system}'], 'exact', 0, .05),
  deploy_staging: t('Deploy a release to staging', ['release'], ['release:{release}'], ['staging'], 'exact', 0, .08),
  backup_data: t('Take a backup of a dataset', ['dataset'], ['data:{dataset}'], ['backup:{dataset}'], 'exact', 0, .05),
  hold_payment: t('Place a hold on a card without charging it', ['customer', 'amount'], ['customer:{customer}'], ['payment:{customer}'], 'exact', 0, .09),
  change_config: t('Change a system setting', ['system', 'setting'], [], ['config:{system}'], 'exact', 0, .04),
  // can only be made up for
  charge_card: t('Charge a customer\'s card', ['customer', 'amount'], ['customer:{customer}'], ['payment:{customer}'], 'refund', 6, .07),
  refund_payment: t('Refund a payment', ['customer', 'amount'], ['customer:{customer}'], ['payment:{customer}'], 'recharge', 25, .04),
  book_travel: t('Book a flight or hotel', ['person', 'trip'], [], ['trip:{person}'], 'cancel for a fee', 80, .1),
  create_shipment: t('Buy a shipping label and book a pickup', ['order'], ['hold:{order}', 'customer:{order}'], ['shipment:{order}'], 'cancel for a fee', 9, .08),
  deploy_production: t('Deploy a release to production', ['release'], ['release:{release}', 'staging'], ['production'], 'roll back', 60, .07),
  place_purchase_order: t('Send a purchase order to a supplier', ['supplier', 'items'], [], ['po:{supplier}'], 'cancel for a fee', 120, .06),
  // cannot be undone
  send_email: t('Send an email to a person or customer', ['to', 'about'], [], ['message:{to}'], null, 20, .03, false, false),
  send_bulk_email: t('Email a whole customer list', ['list', 'about'], [], ['message:{list}'], null, 400, .04, false, true),
  post_public: t('Post on the company\'s public channels', ['about'], [], ['public'], null, 300, .03, false, true),
  delete_data: t('Permanently delete a dataset', ['dataset'], ['backup:{dataset}'], ['data:{dataset}'], null, 900, .05),
  close_account: t('Permanently close a customer account', ['customer'], ['payment:{customer}'], ['customer:{customer}'], null, 250, .05),
  pay_supplier: t('Send a bank transfer to a supplier', ['supplier', 'amount'], [], ['bank:{supplier}'], null, 500, .06),
  wipe_device: t('Remotely wipe a laptop', ['person'], [], ['device:{person}'], null, 350, .08),
  file_with_regulator: t('Submit an official filing', ['filing'], [], ['filing:{filing}'], null, 600, .07),
  sign_contract: t('Sign and send a contract', ['party'], [], ['contract:{party}'], null, 450, .05)
}
