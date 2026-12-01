const Mess = require('../models/Mess');
const User = require('../models/User');

async function presentUser(user) {
  const populated = await User.findById(user._id).populate('plan', 'name monthlyFee description');
  const data = populated.toSafeJSON();
  if (user.mess) {
    const mess = await Mess.findById(user.mess);
    if (mess) {
      data.mess = {
        _id: mess._id,
        name: mess.name,
        address: mess.address,
        city: mess.city,
        contactEmail: mess.contactEmail,
        contactPhone: mess.contactPhone,
        logo: mess.logo,
        currency: mess.currency,
        settings: mess.settings,
        status: mess.status,
        owner: mess.owner,
      };
    }
  }
  return data;
}

module.exports = { presentUser };
